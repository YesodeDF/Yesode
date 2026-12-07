import crypto from 'node:crypto';
import zlib from 'node:zlib';
import { promisify } from 'node:util';
import { sanitizeSnapshotPayload, type RawPageSnapshotPayload } from '@yesode/seo-core';
import type { SnapshotStoragePort, StoredSnapshotRef } from '../../domain/ports/SnapshotStoragePort.ts';

const gzip = promisify(zlib.gzip);
const gunzip = promisify(zlib.gunzip);

export function buildSnapshotObjectKey(propertyId: number, crawlRunId: number): string {
  return `seo/prop_${propertyId}/run_${crawlRunId}/${crypto.randomUUID()}.json.gz`;
}

export class InMemorySnapshotStorageAdapter implements SnapshotStoragePort {
  private readonly store = new Map<string, { compressed: Buffer; createdAtIso: string }>();

  public async putSnapshot(
    propertyId: number,
    crawlRunId: number,
    payload: RawPageSnapshotPayload,
  ): Promise<StoredSnapshotRef> {
    const clean = sanitizeSnapshotPayload(payload);
    const jsonBytes = Buffer.from(JSON.stringify(clean), 'utf8');
    const compressed = await gzip(jsonBytes);
    const key = buildSnapshotObjectKey(propertyId, crawlRunId);
    const uri = `memory://${key}`;
    const sha256 = crypto.createHash('sha256').update(compressed).digest('hex');

    this.store.set(uri, { compressed, createdAtIso: payload.collectedAt || new Date().toISOString() });
    return {
      uri,
      key,
      compressedBytes: compressed.byteLength,
      sha256,
    };
  }

  public async getSnapshotJson(uri: string): Promise<string | null> {
    const entry = this.store.get(uri);
    if (!entry) return null;
    const raw = await gunzip(entry.compressed);
    return raw.toString('utf8');
  }

  public async deleteExpiredBefore(propertyId: number, cutoffIso: string): Promise<number> {
    const prefix = `memory://seo/prop_${propertyId}/`;
    const cutoffMs = Date.parse(cutoffIso);
    let deleted = 0;
    for (const [uri, entry] of this.store.entries()) {
      if (uri.startsWith(prefix) && Date.parse(entry.createdAtIso) < cutoffMs) {
        this.store.delete(uri);
        deleted++;
      }
    }
    return deleted;
  }
}

export interface R2StorageConfig {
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

function signR2Request(
  config: R2StorageConfig,
  method: 'GET' | 'PUT' | 'DELETE',
  key: string,
  payloadHash: string,
  extraHeaders: Record<string, string> = {},
): { url: string; headers: Record<string, string> } {
  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
  const dateStamp = amzDate.slice(0, 8);
  const host = `${config.accountId}.r2.cloudflarestorage.com`;
  const canonicalUri = `/${config.bucket}/${key}`;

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

export class R2SnapshotStorageAdapter implements SnapshotStoragePort {
  private readonly config: R2StorageConfig;

  constructor(config: R2StorageConfig) {
    this.config = config;
  }

  public async putSnapshot(
    propertyId: number,
    crawlRunId: number,
    payload: RawPageSnapshotPayload,
  ): Promise<StoredSnapshotRef> {
    const clean = sanitizeSnapshotPayload(payload);
    const compressed = await gzip(Buffer.from(JSON.stringify(clean), 'utf8'));
    const key = buildSnapshotObjectKey(propertyId, crawlRunId);
    const sha256 = sha256Hex(compressed);

    const signed = signR2Request(this.config, 'PUT', key, sha256, {
      'content-encoding': 'gzip',
      'content-type': 'application/json',
    });

    const res = await fetch(signed.url, {
      method: 'PUT',
      headers: signed.headers,
      body: new Uint8Array(compressed),
    });
    if (!res.ok) {
      throw new Error(`R2 putSnapshot failed (${res.status})`);
    }

    return {
      uri: `r2://${this.config.bucket}/${key}`,
      key,
      compressedBytes: compressed.byteLength,
      sha256,
    };
  }

  public async getSnapshotJson(uri: string): Promise<string | null> {
    const prefix = `r2://${this.config.bucket}/`;
    if (!uri.startsWith(prefix)) return null;
    const key = uri.slice(prefix.length);
    const signed = signR2Request(this.config, 'GET', key, sha256Hex(''));
    const res = await fetch(signed.url, { method: 'GET', headers: signed.headers });
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(`R2 getSnapshot failed (${res.status})`);

    const buf = Buffer.from(await res.arrayBuffer());
    const raw = await gunzip(buf);
    return raw.toString('utf8');
  }

  public async deleteObjectByUri(uri: string): Promise<boolean> {
    const prefix = `r2://${this.config.bucket}/`;
    if (!uri.startsWith(prefix)) return false;
    const key = uri.slice(prefix.length);
    const signed = signR2Request(this.config, 'DELETE', key, sha256Hex(''));
    const res = await fetch(signed.url, { method: 'DELETE', headers: signed.headers });
    return res.ok || res.status === 404;
  }

  public async deleteExpiredBefore(_propertyId: number, _cutoffIso: string): Promise<number> {
    // Retention deletion is driven from Postgres seo_page_snapshots.raw_snapshot_uri list
    // using deleteObjectByUri() so deleted DB references match R2 object removal deterministically.
    return 0;
  }
}

export function resolveSnapshotStorageFromEnv(): SnapshotStoragePort {
  const accountId = process.env.R2_ACCOUNT_ID?.trim();
  const bucket = process.env.R2_SEO_BUCKET?.trim();
  const accessKeyId = process.env.R2_ACCESS_KEY_ID?.trim();
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY?.trim();
  if (accountId && bucket && accessKeyId && secretAccessKey) {
    return new R2SnapshotStorageAdapter({ accountId, bucket, accessKeyId, secretAccessKey });
  }
  return new InMemorySnapshotStorageAdapter();
}
