const SENSITIVE_HEADERS = new Set([
  'cookie',
  'set-cookie',
  'authorization',
  'proxy-authorization',
  'x-api-key',
  'x-auth-token',
  'x-csrf-token',
  'x-xsrf-token',
  'x-setup-token',
]);

const SENSITIVE_QUERY_PARAMS = new Set([
  'token',
  'access_token',
  'refresh_token',
  'id_token',
  'code',
  'key',
  'api_key',
  'apikey',
  'auth',
  'session',
  'sessionid',
  'sid',
  'sig',
  'signature',
  'password',
  'passwd',
  'secret',
  'email',
]);

export const DEFAULT_MAX_SNAPSHOT_BYTES = 1_048_576; // 1 MB uncompressed

export function sanitizeHeaders(headers: Record<string, string | string[] | undefined>): Record<string, string> {
  const clean: Record<string, string> = {};
  for (const [rawKey, rawVal] of Object.entries(headers)) {
    const key = rawKey.toLowerCase();
    if (SENSITIVE_HEADERS.has(key) || rawVal === undefined) continue;
    clean[key] = Array.isArray(rawVal) ? rawVal.join(', ') : String(rawVal);
  }
  return clean;
}

export function sanitizeUrlForStorage(rawUrl: string): string {
  try {
    const u = new URL(rawUrl);
    for (const param of [...u.searchParams.keys()]) {
      if (SENSITIVE_QUERY_PARAMS.has(param.toLowerCase())) {
        u.searchParams.set(param, '[REDACTED]');
      }
    }
    u.username = '';
    u.password = '';
    return u.toString();
  } catch {
    return rawUrl;
  }
}

export function truncateUtf8(input: string, maxBytes = DEFAULT_MAX_SNAPSHOT_BYTES): {
  content: string;
  truncated: boolean;
} {
  const buf = Buffer.from(input, 'utf8');
  if (buf.byteLength <= maxBytes) {
    return { content: input, truncated: false };
  }
  return {
    content: buf.subarray(0, maxBytes).toString('utf8'),
    truncated: true,
  };
}

export interface RawPageSnapshotPayload {
  url: string;
  finalUrl: string;
  httpStatus: number;
  headers: Record<string, string | string[] | undefined>;
  rawHtml: string;
  renderedHtml?: string;
  collectedAt: string;
}

export interface SanitizedSnapshotPayload {
  url: string;
  finalUrl: string;
  httpStatus: number;
  headers: Record<string, string>;
  rawHtml: string;
  rawHtmlTruncated: boolean;
  renderedHtml?: string;
  renderedHtmlTruncated?: boolean;
  collectedAt: string;
}

export function sanitizeSnapshotPayload(
  payload: RawPageSnapshotPayload,
  maxBytesPerHtml = DEFAULT_MAX_SNAPSHOT_BYTES,
): SanitizedSnapshotPayload {
  const rawHtml = truncateUtf8(payload.rawHtml, maxBytesPerHtml);
  const rendered =
    payload.renderedHtml !== undefined
      ? truncateUtf8(payload.renderedHtml, maxBytesPerHtml)
      : undefined;

  return {
    url: sanitizeUrlForStorage(payload.url),
    finalUrl: sanitizeUrlForStorage(payload.finalUrl),
    httpStatus: payload.httpStatus,
    headers: sanitizeHeaders(payload.headers),
    rawHtml: rawHtml.content,
    rawHtmlTruncated: rawHtml.truncated,
    ...(rendered
      ? { renderedHtml: rendered.content, renderedHtmlTruncated: rendered.truncated }
      : {}),
    collectedAt: payload.collectedAt,
  };
}
