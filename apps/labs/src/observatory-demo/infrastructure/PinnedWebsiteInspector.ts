import http from 'node:http';
import https from 'node:https';
import { isIP } from 'node:net';
import { validateAndPinUrlTarget, type ValidatedUrlTarget } from '../../../../../packages/seo-core/src/security/SsrfUrlGuard.ts';
import { SECURITY_HEADER_NAMES, type WebsiteHealthReport } from '../domain/WebsiteHealthReport.ts';

const MAX_REDIRECTS = 3;
const TIME_BUDGET_MS = 8000;

type HeaderResult = { status: number; headers: http.IncomingHttpHeaders };
type TargetValidator = (url: string) => Promise<ValidatedUrlTarget>;
type HeaderTransport = (target: ValidatedUrlTarget, timeoutMs: number) => Promise<HeaderResult>;

function withinDeadline<T>(work: Promise<T>, timeoutMs: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Inspection deadline exceeded.')), timeoutMs);
    work.then(resolve, reject).finally(() => clearTimeout(timer));
  });
}

export const requestPinnedHeaders: HeaderTransport = (target, timeoutMs) => new Promise((resolve, reject) => {
  const secure = target.url.protocol === 'https:';
  const hostname = target.url.hostname.replace(/^\[|\]$/g, '');
  const transport = secure ? https : http;
  // Connect to the validated IP directly; preserve the HTTP Host and TLS identity.
  const request = transport.request({
    hostname: target.pinnedIp,
    port: target.port,
    path: target.url.pathname + target.url.search,
    method: 'HEAD',
    agent: false,
    maxHeaderSize: 16384,
    headers: { Host: target.url.host, 'User-Agent': 'YesodeObservatory/1.0 (+https://yesode.com)' },
    ...(secure && !isIP(hostname) ? { servername: hostname } : {}),
    ...(secure ? { rejectUnauthorized: true } : {}),
  }, (response) => {
    resolve({ status: response.statusCode || 0, headers: response.headers });
    response.destroy();
  });
  const timer = setTimeout(() => request.destroy(new Error('Inspection deadline exceeded.')), timeoutMs);
  request.on('close', () => clearTimeout(timer));
  request.on('error', reject);
  request.end();
});

export async function inspectWebsite(
  rawUrl: string,
  validate: TargetValidator = validateAndPinUrlTarget,
  request: HeaderTransport = requestPinnedHeaders,
): Promise<WebsiteHealthReport> {
  const startedAt = Date.now();
  const remaining = () => {
    const time = TIME_BUDGET_MS - (Date.now() - startedAt);
    if (time <= 0) throw new Error('Inspection deadline exceeded.');
    return time;
  };
  let current = new URL(rawUrl);
  if (current.search || current.username || current.password) throw new Error('Use a URL without query parameters or credentials.');
  current.hash = '';
  const visited = new Set<string>();
  for (let redirects = 0; redirects <= MAX_REDIRECTS; redirects += 1) {
    if (current.search || current.username || current.password) throw new Error('Redirect contains unsupported URL parameters.');
    if (visited.has(current.href)) throw new Error('Redirect loop detected.');
    visited.add(current.href);
    const target = await withinDeadline(validate(current.href), remaining());
    const response = await request(target, remaining());
    const location = response.headers.location;
    if ([301, 302, 303, 307, 308].includes(response.status) && location) {
      if (redirects === MAX_REDIRECTS) throw new Error('Redirect limit reached.');
      current = new URL(location, current);
      current.hash = '';
      continue;
    }
    return {
      finalOrigin: current.origin,
      status: response.status,
      responseTimeMs: Date.now() - startedAt,
      redirectCount: redirects,
      https: current.protocol === 'https:',
      presentHeaders: SECURITY_HEADER_NAMES.filter((name) => Boolean(response.headers[name])),
      checkedAt: new Date().toISOString(),
    };
  }
  throw new Error('Redirect limit reached.');
}
