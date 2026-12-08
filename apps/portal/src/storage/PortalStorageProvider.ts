import crypto from 'node:crypto';
import path from 'node:path';

export const PORTAL_MAX_FILE_BYTES = 25 * 1024 * 1024; // 25 MB

const ALLOWED_EXTENSIONS = new Set([
  '.pdf',
  '.png',
  '.jpg',
  '.jpeg',
  '.webp',
  '.docx',
  '.xlsx',
  '.pptx',
  '.csv',
  '.txt',
  '.md',
  '.zip',
]);

const BLOCKED_EXTENSIONS = new Set([
  '.html',
  '.htm',
  '.svg',
  '.js',
  '.mjs',
  '.cjs',
  '.exe',
  '.sh',
  '.bat',
  '.cmd',
  '.ps1',
]);

const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'text/csv',
  'text/plain',
  'text/markdown',
  'application/zip',
  'application/x-zip-compressed',
]);

export interface ValidatedUploadFile {
  safeOriginalName: string;
  extension: string;
  mimeType: string;
  sizeBytes: number;
  checksumSha256: string;
  storageKey: string;
}

function hasValidMagicBytes(ext: string, buffer: Buffer): boolean {
  if (buffer.length === 0) return false;
  if (ext === '.pdf') return buffer.subarray(0, 4).toString('ascii') === '%PDF';
  if (ext === '.png') {
    return (
      buffer.length >= 8 &&
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47
    );
  }
  if (ext === '.jpg' || ext === '.jpeg') {
    return buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }
  if (ext === '.webp') {
    return (
      buffer.length >= 12 &&
      buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buffer.subarray(8, 12).toString('ascii') === 'WEBP'
    );
  }
  if (ext === '.zip' || ext === '.docx' || ext === '.xlsx' || ext === '.pptx') {
    return buffer.length >= 2 && buffer[0] === 0x50 && buffer[1] === 0x4b;
  }
  return true; // text/csv/md validated by extension + content-disposition attachment
}

export function sanitizeFilename(rawName: string): string {
  const base = path.basename(rawName.replace(/\\/g, '/')).trim();
  const cleaned = base.replace(/[^a-zA-Z0-9._-]/g, '_');
  return cleaned || 'deliverable';
}

export function validateDeliverableFile(input: {
  companyId: number;
  projectId: number;
  filename: string;
  mimeType: string;
  content: Buffer;
}): ValidatedUploadFile {
  const safeOriginalName = sanitizeFilename(input.filename);
  const ext = path.extname(safeOriginalName).toLowerCase();

  if (BLOCKED_EXTENSIONS.has(ext) || !ALLOWED_EXTENSIONS.has(ext)) {
    throw new Error(`File extension "${ext || '(none)'}" is not permitted in Client Portal.`);
  }

  const normalizedMime = input.mimeType.split(';')[0].trim().toLowerCase();
  if (!ALLOWED_MIME_TYPES.has(normalizedMime)) {
    throw new Error(`MIME type "${normalizedMime}" is not permitted.`);
  }

  if (input.content.length <= 0 || input.content.length > PORTAL_MAX_FILE_BYTES) {
    throw new Error(`File size must be between 1 byte and ${PORTAL_MAX_FILE_BYTES} bytes.`);
  }

  if (!hasValidMagicBytes(ext, input.content)) {
    throw new Error(`File content signature does not match extension "${ext}".`);
  }

  const checksumSha256 = crypto.createHash('sha256').update(input.content).digest('hex');
  const storageKey = `org_${input.companyId}/proj_${input.projectId}/${crypto.randomUUID()}${ext}`;

  return {
    safeOriginalName,
    extension: ext,
    mimeType: normalizedMime,
    sizeBytes: input.content.length,
    checksumSha256,
    storageKey,
  };
}

function resolveStorageSigningSecret(): string {
  const s = process.env.PORTAL_STORAGE_SIGNING_SECRET?.trim() || process.env.PORTAL_SESSION_SECRET?.trim();
  if (s && s.length >= 16) return s;
  if (process.env.VERCEL_ENV === 'production' || process.env.NODE_ENV === 'production') {
    throw new Error('PORTAL_STORAGE_SIGNING_SECRET must be configured in production.');
  }
  return 'yesode-portal-dev-storage-signing-secret';
}

export function createSignedDownloadToken(params: {
  versionId: number;
  companyId: number;
  storageKey: string;
  ttlSeconds?: number;
}): { token: string; expiresAt: number } {
  const ttl = params.ttlSeconds ?? 300; // 5 minutes
  const expiresAt = Math.floor(Date.now() / 1000) + ttl;
  const payload = Buffer.from(
    JSON.stringify({
      vid: params.versionId,
      cid: params.companyId,
      key: params.storageKey,
      exp: expiresAt,
    })
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', resolveStorageSigningSecret())
    .update(payload)
    .digest('base64url');
  return { token: `${payload}.${sig}`, expiresAt };
}

export function verifySignedDownloadToken(
  token: string,
  expectedCompanyId: number
): { versionId: number; companyId: number; storageKey: string } | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 2) return null;
    const [payload, sig] = parts;
    const expectedSig = crypto
      .createHmac('sha256', resolveStorageSigningSecret())
      .update(payload)
      .digest('base64url');
    const a = Buffer.from(sig);
    const b = Buffer.from(expectedSig);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;

    const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      vid: number;
      cid: number;
      key: string;
      exp: number;
    };
    if (decoded.exp < Math.floor(Date.now() / 1000)) return null;
    if (decoded.cid !== expectedCompanyId) return null;
    return { versionId: decoded.vid, companyId: decoded.cid, storageKey: decoded.key };
  } catch {
    return null;
  }
}

export interface PortalStorageProvider {
  putObject: (storageKey: string, content: Buffer, mimeType: string) => Promise<void>;
  getSignedDownloadUrl: (params: {
    versionId: number;
    companyId: number;
    storageKey: string;
    filename: string;
  }) => Promise<{ url: string; expiresAt: string }>;
  getObject?: (storageKey: string) => Promise<Buffer | null>;
}

export class InMemoryPortalStorageProvider implements PortalStorageProvider {
  private readonly store = new Map<string, Buffer>();

  public async putObject(storageKey: string, content: Buffer): Promise<void> {
    this.store.set(storageKey, Buffer.from(content));
  }

  public async getObject(storageKey: string): Promise<Buffer | null> {
    return this.store.get(storageKey) ?? null;
  }

  public async getSignedDownloadUrl(params: {
    versionId: number;
    companyId: number;
    storageKey: string;
    filename: string;
  }): Promise<{ url: string; expiresAt: string }> {
    const { token, expiresAt } = createSignedDownloadToken({
      versionId: params.versionId,
      companyId: params.companyId,
      storageKey: params.storageKey,
      ttlSeconds: 300,
    });
    return {
      url: `/api/portal?action=download&token=${encodeURIComponent(token)}`,
      expiresAt: new Date(expiresAt * 1000).toISOString(),
    };
  }
}

export interface PortalR2Config {
  accountId: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
}

function hmacSha256(key: Buffer | string, data: string): Buffer {
  return crypto.createHmac('sha256', key).update(data).digest();
}

function sha256Hex(data: Buffer | string): string {
  return crypto.createHash('sha256').update(data).digest('hex');
}

function signR2PortalRequest(
  config: PortalR2Config,
  method: 'GET' | 'PUT' | 'DELETE',
  key: string,
  payloadHash: string,
  extraHeaders: Record<string, string> = {},
): { url: string; headers: Record<string, string> } {
  const cleanKey = `portal/${key.replace(/^\/+/, '')}`;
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

export class R2PortalStorageProvider implements PortalStorageProvider {
  private readonly config: PortalR2Config;

  constructor(config: PortalR2Config) {
    this.config = config;
  }

  public async putObject(storageKey: string, content: Buffer, mimeType: string): Promise<void> {
    const signed = signR2PortalRequest(this.config, 'PUT', storageKey, sha256Hex(content), {
      'content-type': mimeType,
    });
    const res = await fetch(signed.url, {
      method: 'PUT',
      headers: signed.headers,
      body: new Uint8Array(content),
    });
    if (!res.ok) {
      throw new Error(`Portal R2 PUT failed (${res.status})`);
    }
  }

  public async getObject(storageKey: string): Promise<Buffer | null> {
    const signed = signR2PortalRequest(this.config, 'GET', storageKey, sha256Hex(''));
    const res = await fetch(signed.url, { method: 'GET', headers: signed.headers });
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(`Portal R2 GET failed (${res.status})`);
    return Buffer.from(await res.arrayBuffer());
  }

  public async getSignedDownloadUrl(params: {
    versionId: number;
    companyId: number;
    storageKey: string;
    filename: string;
  }): Promise<{ url: string; expiresAt: string }> {
    const { token, expiresAt } = createSignedDownloadToken({
      versionId: params.versionId,
      companyId: params.companyId,
      storageKey: params.storageKey,
      ttlSeconds: 300,
    });
    return {
      url: `/api/portal?action=download&token=${encodeURIComponent(token)}`,
      expiresAt: new Date(expiresAt * 1000).toISOString(),
    };
  }
}

export function resolvePortalStorageFromEnv(): PortalStorageProvider {
  const accountId = process.env.R2_ACCOUNT_ID?.trim();
  const bucket = (process.env.R2_PORTAL_BUCKET || process.env.R2_MEDIA_BUCKET)?.trim();
  const accessKeyId = process.env.R2_ACCESS_KEY_ID?.trim();
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY?.trim();

  if (accountId && bucket && accessKeyId && secretAccessKey) {
    return new R2PortalStorageProvider({ accountId, bucket, accessKeyId, secretAccessKey });
  }

  if (
    process.env.NODE_ENV === 'production' &&
    process.env.PORTAL_ALLOW_IN_MEMORY_STORAGE !== 'true'
  ) {
    throw new Error(
      'Portal durable storage requires R2 credentials in production (fail-closed). Set R2_ACCOUNT_ID, R2_MEDIA_BUCKET/R2_PORTAL_BUCKET, R2_ACCESS_KEY_ID, and R2_SECRET_ACCESS_KEY.',
    );
  }

  return new InMemoryPortalStorageProvider();
}
