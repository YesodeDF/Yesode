import http from 'node:http';
import https from 'node:https';
import { isIP } from 'node:net';
import { validateAndPinUrlTarget, type ValidatedUrlTarget } from '../../../../../packages/seo-core/src/security/SsrfUrlGuard.ts';
import {
  SECURITY_HEADER_NAMES,
  type DiagnosticReachability,
  type WebsiteDiagnosticFinding,
  type WebsiteHealthReport,
} from '../domain/WebsiteHealthReport.ts';

const MAX_REDIRECTS = 3;
const TIME_BUDGET_MS = 8000;

type HeaderResult = { status: number; headers: http.IncomingHttpHeaders };
type TargetValidator = (url: string) => Promise<ValidatedUrlTarget>;
type HeaderTransport = (
  target: ValidatedUrlTarget,
  timeoutMs: number,
  method?: 'HEAD' | 'GET',
) => Promise<HeaderResult>;

function withinDeadline<T>(work: Promise<T>, timeoutMs: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Inspection deadline exceeded.')), timeoutMs);
    work.then(resolve, reject).finally(() => clearTimeout(timer));
  });
}

export const requestPinnedHeaders: HeaderTransport = (target, timeoutMs, method = 'HEAD') =>
  new Promise((resolve, reject) => {
    const secure = target.url.protocol === 'https:';
    const hostname = target.url.hostname.replace(/^\[|\]$/g, '');
    const transport = secure ? https : http;
    // Connect to the validated IP directly; preserve the HTTP Host and TLS identity.
    const request = transport.request(
      {
        hostname: target.pinnedIp,
        port: target.port,
        path: target.url.pathname + target.url.search,
        method,
        agent: false,
        maxHeaderSize: 16384,
        headers: { Host: target.url.host, 'User-Agent': 'YesodeObservatory/1.0 (+https://yesode.com)' },
        ...(secure && !isIP(hostname) ? { servername: hostname } : {}),
        ...(secure ? { rejectUnauthorized: true } : {}),
      },
      (response) => {
        resolve({ status: response.statusCode || 0, headers: response.headers });
        response.destroy();
      },
    );
    const timer = setTimeout(() => request.destroy(new Error('Inspection deadline exceeded.')), timeoutMs);
    request.on('close', () => clearTimeout(timer));
    request.on('error', reject);
    request.end();
  });

function classifyReachability(status: number): DiagnosticReachability {
  if (status === 403 || status === 429) return 'blocked';
  if (status >= 500 || status === 0) return 'unreachable';
  return 'reachable';
}

function buildFindings(
  status: number,
  isHttps: boolean,
  presentHeaders: string[],
): WebsiteDiagnosticFinding[] {
  const findings: WebsiteDiagnosticFinding[] = [];
  if (status === 403 || status === 429) {
    findings.push({ id: 'waf_blocked', severity: 'warning', code: 'waf_blocked' });
    return findings;
  }
  if (status >= 500) {
    findings.push({ id: 'server_error', severity: 'danger', code: 'server_error' });
  }
  if (!isHttps) {
    findings.push({ id: 'no_https', severity: 'danger', code: 'no_https' });
  } else if (!presentHeaders.includes('strict-transport-security')) {
    findings.push({ id: 'missing_hsts', severity: 'warning', code: 'missing_hsts' });
  }
  if (!presentHeaders.includes('content-security-policy')) {
    findings.push({ id: 'missing_csp', severity: 'info', code: 'missing_csp' });
  }
  if (!presentHeaders.includes('x-content-type-options')) {
    findings.push({ id: 'missing_xcto', severity: 'warning', code: 'missing_xcto' });
  }
  return findings;
}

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
  if (current.search || current.username || current.password) {
    throw new Error('Use a URL without query parameters or credentials.');
  }
  current.hash = '';
  const visited = new Set<string>();

  for (let redirects = 0; redirects <= MAX_REDIRECTS; redirects += 1) {
    if (current.search || current.username || current.password) {
      throw new Error('Redirect contains unsupported URL parameters.');
    }
    if (visited.has(current.href)) throw new Error('Redirect loop detected.');
    visited.add(current.href);

    const target = await withinDeadline(validate(current.href), remaining());
    let methodUsed: 'HEAD' | 'GET' = 'HEAD';
    let response = await request(target, remaining(), 'HEAD');
    if (response.status === 405) {
      methodUsed = 'GET';
      response = await request(target, remaining(), 'GET');
    }

    const location = response.headers.location;
    if ([301, 302, 303, 307, 308].includes(response.status) && location) {
      if (redirects === MAX_REDIRECTS) throw new Error('Redirect limit reached.');
      current = new URL(location, current);
      current.hash = '';
      continue;
    }

    const isHttps = current.protocol === 'https:';
    const presentHeaders = SECURITY_HEADER_NAMES.filter((name) => Boolean(response.headers[name]));
    const missingSecurityHeaders = SECURITY_HEADER_NAMES.filter((name) => !response.headers[name]);
    const rawLen = response.headers['content-length'];
    const parsedLen = typeof rawLen === 'string' && /^\d+$/.test(rawLen) ? Number(rawLen) : null;
    const compression = typeof response.headers['content-encoding'] === 'string' ? response.headers['content-encoding'] : null;
    const cacheControl = typeof response.headers['cache-control'] === 'string' ? response.headers['cache-control'] : null;

    return {
      finalOrigin: current.origin,
      finalUrl: current.href,
      status: response.status,
      reachability: classifyReachability(response.status),
      methodUsed,
      responseTimeMs: Date.now() - startedAt,
      redirectCount: redirects,
      https: isHttps,
      presentHeaders,
      missingSecurityHeaders,
      compression,
      cacheControl,
      contentLength: parsedLen,
      findings: buildFindings(response.status, isHttps, presentHeaders),
      coverage: {
        completed: 6,
        unavailable: 0,
        total: 6,
      },
      checkedAt: new Date().toISOString(),
    };
  }
  throw new Error('Redirect limit reached.');
}
