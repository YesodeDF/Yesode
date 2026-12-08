import crypto from 'node:crypto';
import sharp from 'sharp';

export interface R2MediaConfig {
  accountId: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
}

export function resolveR2MediaConfigFromEnv(): R2MediaConfig | null {
  const accountId = process.env.R2_ACCOUNT_ID?.trim();
  const bucket = (process.env.R2_MEDIA_BUCKET || process.env.R2_SEO_BUCKET)?.trim();
  const accessKeyId = process.env.R2_ACCESS_KEY_ID?.trim();
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY?.trim();

  if (!accountId || !bucket || !accessKeyId || !secretAccessKey) {
    return null;
  }
  return { accountId, bucket, accessKeyId, secretAccessKey };
}

function hmacSha256(key: Buffer | string, data: string): Buffer {
  return crypto.createHmac('sha256', key).update(data).digest();
}

export function sha256Hex(data: Buffer | string): string {
  return crypto.createHash('sha256').update(data).digest('hex');
}

export function signR2S3Request(
  config: R2MediaConfig,
  method: 'GET' | 'HEAD' | 'PUT' | 'DELETE',
  key: string,
  payloadHash: string,
  extraHeaders: Record<string, string> = {},
): { url: string; headers: Record<string, string> } {
  const cleanKey = key.replace(/^\/+/, '');
  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
  const dateStamp = amzDate.slice(0, 8);
  const host = `${config.accountId}.r2.cloudflarestorage.com`;
  const canonicalUri = `/${config.bucket}/${cleanKey}`;

  const allHeaders: Record<string, string> = {
    host,
    'x-amz-content-sha256': payloadHash,
    'x-amz-date': amzDate,
    ...extraHeaders,
  };
  const sortedKeys = Object.keys(allHeaders).sort();
  const canonicalHeaders = sortedKeys.map((k) => `${k}:${allHeaders[k]}\n`).join('');
  const signedHeaders = sortedKeys.join(';');

  const canonicalRequest = [
    method,
    canonicalUri,
    '',
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join('\n');

  const credentialScope = `${dateStamp}/auto/s3/aws4_request`;
  const stringToSign = [
    'AWS4-HMAC-SHA256',
    amzDate,
    credentialScope,
    sha256Hex(canonicalRequest),
  ].join('\n');

  const kDate = hmacSha256(`AWS4${config.secretAccessKey}`, dateStamp);
  const kRegion = hmacSha256(kDate, 'auto');
  const kService = hmacSha256(kRegion, 's3');
  const kSigning = hmacSha256(kService, 'aws4_request');
  const signature = crypto.createHmac('sha256', kSigning).update(stringToSign).digest('hex');

  return {
    url: `https://${host}${canonicalUri}`,
    headers: {
      ...allHeaders,
      Authorization: `AWS4-HMAC-SHA256 Credential=${config.accessKeyId}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`,
    },
  };
}

export async function compressImageToWebp(
  input: Buffer,
  options: { maxWidth?: number; quality?: number } = {},
): Promise<{ buffer: Buffer; originalBytes: number; compressedBytes: number }> {
  const maxWidth = options.maxWidth ?? 1920;
  const quality = options.quality ?? 82;

  const buffer = await sharp(input)
    .rotate()
    .resize({ width: maxWidth, withoutEnlargement: true })
    .webp({ quality, effort: 5 })
    .toBuffer();

  return {
    buffer,
    originalBytes: input.byteLength,
    compressedBytes: buffer.byteLength,
  };
}

export async function putR2Object(
  config: R2MediaConfig,
  key: string,
  body: Buffer,
  contentType: string,
  cacheControl = 'public, max-age=31536000, immutable',
): Promise<void> {
  const payloadHash = sha256Hex(body);
  const signed = signR2S3Request(config, 'PUT', key, payloadHash, {
    'cache-control': cacheControl,
    'content-type': contentType,
  });

  const res = await fetch(signed.url, {
    method: 'PUT',
    headers: signed.headers,
    body: new Uint8Array(body),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`R2 PUT ${key} failed (${res.status}): ${errText}`);
  }
}

export async function deleteR2Object(config: R2MediaConfig, key: string): Promise<boolean> {
  const emptyHash = sha256Hex('');
  const signed = signR2S3Request(config, 'DELETE', key, emptyHash);
  const res = await fetch(signed.url, {
    method: 'DELETE',
    headers: signed.headers,
  });
  return res.ok || res.status === 404;
}
