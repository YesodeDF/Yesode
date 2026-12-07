import http from 'node:http';
import https from 'node:https';
import {
  validateAndPinUrlTarget,
  type ValidatedUrlTarget,
} from '@yesode/seo-core';

export interface RedirectHop {
  url: string;
  status: number;
  location?: string;
}

export interface HttpFetchResult {
  requestedUrl: string;
  finalUrl: string;
  status: number;
  headers: Record<string, string>;
  body: string;
  redirectChain: RedirectHop[];
  redirectLoop: boolean;
  truncatedBySizeLimit: boolean;
}

export interface HttpFetcherOptions {
  timeoutMs?: number;
  maxResponseBytes?: number;
  maxRedirects?: number;
  userAgent?: string;
  validateTarget?: (rawUrl: string) => Promise<ValidatedUrlTarget>;
}

function singlePinnedRequest(
  target: ValidatedUrlTarget,
  timeoutMs: number,
  maxResponseBytes: number,
  userAgent: string,
): Promise<{
  status: number;
  headers: Record<string, string>;
  body: string;
  truncated: boolean;
}> {
  return new Promise((resolve, reject) => {
    const isHttps = target.url.protocol === 'https:';
    const lib = isHttps ? https : http;

    const req = lib.request(
      {
        hostname: target.hostname,
        port: target.port,
        path: `${target.url.pathname}${target.url.search}`,
        method: 'GET',
        headers: {
          Host: target.url.host,
          'User-Agent': userAgent,
          Accept: 'text/html,application/xhtml+xml,application/xml,text/plain;q=0.9,*/*;q=0.8',
          'Accept-Encoding': 'identity',
        },
        lookup: (_host, _opts, cb) => {
          cb(null, target.pinnedIp, target.ipFamily);
        },
        ...(isHttps ? { servername: target.hostname } : {}),
        timeout: timeoutMs,
      },
      (res) => {
        const chunks: Buffer[] = [];
        let totalBytes = 0;
        let truncated = false;

        res.on('data', (chunk: Buffer) => {
          totalBytes += chunk.byteLength;
          if (totalBytes <= maxResponseBytes) {
            chunks.push(chunk);
          } else {
            truncated = true;
            req.destroy();
          }
        });

        res.on('end', () => {
          const headers: Record<string, string> = {};
          for (const [k, v] of Object.entries(res.headers)) {
            if (v !== undefined) {
              headers[k.toLowerCase()] = Array.isArray(v) ? v.join(', ') : String(v);
            }
          }
          resolve({
            status: res.statusCode || 0,
            headers,
            body: Buffer.concat(chunks).toString('utf8'),
            truncated,
          });
        });

        res.on('error', (err) => {
          if (truncated) {
            resolve({
              status: res.statusCode || 0,
              headers: {},
              body: Buffer.concat(chunks).toString('utf8'),
              truncated: true,
            });
          } else {
            reject(err);
          }
        });
      },
    );

    req.on('timeout', () => {
      req.destroy(new Error(`HTTP timeout after ${timeoutMs}ms`));
    });
    req.on('error', reject);
    req.end();
  });
}

export async function fetchWithSsrfAndRedirects(
  initialUrl: string,
  options: HttpFetcherOptions = {},
): Promise<HttpFetchResult> {
  const timeoutMs = options.timeoutMs ?? 12_000;
  const maxResponseBytes = options.maxResponseBytes ?? 5 * 1024 * 1024;
  const maxRedirects = options.maxRedirects ?? 10;
  const userAgent = options.userAgent ?? 'YesodeSearchBot/1.0 (+https://yesode.com)';
  const validateTarget = options.validateTarget ?? ((u: string) => validateAndPinUrlTarget(u));

  const visited = new Set<string>();
  const redirectChain: RedirectHop[] = [];
  let currentUrl = initialUrl;

  for (let hop = 0; hop <= maxRedirects; hop++) {
    if (visited.has(currentUrl)) {
      return {
        requestedUrl: initialUrl,
        finalUrl: currentUrl,
        status: 0,
        headers: {},
        body: '',
        redirectChain,
        redirectLoop: true,
        truncatedBySizeLimit: false,
      };
    }
    visited.add(currentUrl);

    const pinnedTarget = await validateTarget(currentUrl);
    const res = await singlePinnedRequest(pinnedTarget, timeoutMs, maxResponseBytes, userAgent);

    const isRedirect = res.status >= 300 && res.status < 400 && Boolean(res.headers.location);
    if (isRedirect && hop < maxRedirects) {
      const nextUrl = new URL(res.headers.location, currentUrl).toString();
      redirectChain.push({ url: currentUrl, status: res.status, location: nextUrl });
      currentUrl = nextUrl;
      continue;
    }

    return {
      requestedUrl: initialUrl,
      finalUrl: currentUrl,
      status: res.status,
      headers: res.headers,
      body: res.body,
      redirectChain,
      redirectLoop: false,
      truncatedBySizeLimit: res.truncated,
    };
  }

  return {
    requestedUrl: initialUrl,
    finalUrl: currentUrl,
    status: 0,
    headers: {},
    body: '',
    redirectChain,
    redirectLoop: true,
    truncatedBySizeLimit: false,
  };
}
