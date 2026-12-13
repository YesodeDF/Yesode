import { createHmac, randomUUID } from 'node:crypto';
import http from 'node:http';
import https from 'node:https';
import { isIP } from 'node:net';
import type { VercelRequest, VercelResponse } from '@vercel/node';
import {
  extractHtmlSignals,
  validateAndPinUrlTarget,
  type ValidatedUrlTarget,
} from '../../../../../../packages/seo-core/src/index.ts';
import { buildPublicSearchReport, type FetchedPublicPage } from '../../domain/PublicSearchAudit.ts';

const MAX_PAGES = 5;
const MAX_REDIRECTS = 3;
const REQUEST_TIMEOUT_MS = 10_000;
const MAX_HTML_BYTES = 1_500_000;

const SEARCH_QUOTA_SCRIPT = `
local user = tonumber(redis.call('GET', KEYS[1]) or '0')
local total = tonumber(redis.call('GET', KEYS[2]) or '0')
if user >= 3 or total >= 50 then return 0 end
if redis.call('INCR', KEYS[1]) == 1 then redis.call('EXPIRE', KEYS[1], 3600) end
if redis.call('INCR', KEYS[2]) == 1 then redis.call('EXPIRE', KEYS[2], 172800) end
return 1
`;

async function reserveSearchQuota(req: VercelRequest): Promise<boolean> {
  const endpoint = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!endpoint || !token) throw new Error('Quota backend unavailable.');
  const forwarded = req.headers['x-vercel-forwarded-for'];
  const ip =
    process.env.VERCEL === '1' && typeof forwarded === 'string'
      ? forwarded.split(',')[0].trim()
      : req.socket.remoteAddress || 'unknown';
  const fingerprint = createHmac('sha256', token).update(ip).digest('hex');
  const hour = Math.floor(Date.now() / 3_600_000);
  const day = Math.floor(Date.now() / 86_400_000);
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify([
      'EVAL',
      SEARCH_QUOTA_SCRIPT,
      '2',
      `search:public:ip:${fingerprint}:${hour}`,
      `search:public:day:${day}`,
    ]),
    signal: AbortSignal.timeout(2000),
    redirect: 'error',
  });
  if (!response.ok) throw new Error('Quota backend unavailable.');
  const data = (await response.json()) as { result?: number; error?: string };
  if (data.error || (data.result !== 0 && data.result !== 1)) {
    throw new Error('Quota backend unavailable.');
  }
  return data.result === 1;
}

function pinnedGetRequest(target: ValidatedUrlTarget, timeoutMs: number): Promise<{
  status: number;
  headers: Record<string, string>;
  body: string;
}> {
  return new Promise((resolve, reject) => {
    const secure = target.url.protocol === 'https:';
    const hostname = target.url.hostname.replace(/^\[|\]$/g, '');
    const transport = secure ? https : http;
    const request = transport.request(
      {
        hostname: target.pinnedIp,
        port: target.port,
        path: target.url.pathname + target.url.search,
        method: 'GET',
        agent: false,
        headers: {
          Host: target.url.host,
          'User-Agent': 'YesodeSearchAudit/1.0 (+https://labs.yesode.com)',
          Accept: 'text/html,text/plain;q=0.8',
        },
        ...(secure && !isIP(hostname) ? { servername: hostname } : {}),
        ...(secure ? { rejectUnauthorized: true } : {}),
      },
      (res) => {
        const chunks: Buffer[] = [];
        let bytes = 0;
        res.on('data', (chunk: Buffer) => {
          bytes += chunk.length;
          if (bytes <= MAX_HTML_BYTES) {
            chunks.push(chunk);
          } else {
            res.destroy();
          }
        });
        res.on('end', () => {
          const headers: Record<string, string> = {};
          for (const [k, v] of Object.entries(res.headers)) {
            if (typeof v === 'string') headers[k.toLowerCase()] = v;
          }
          resolve({
            status: res.statusCode || 0,
            headers,
            body: Buffer.concat(chunks).toString('utf8'),
          });
        });
        res.on('error', reject);
      },
    );
    const timer = setTimeout(() => request.destroy(new Error('Request timeout.')), timeoutMs);
    request.on('close', () => clearTimeout(timer));
    request.on('error', reject);
    request.end();
  });
}

async function fetchPinnedPage(
  rawUrl: string,
  validate: (u: string) => Promise<ValidatedUrlTarget> = validateAndPinUrlTarget,
): Promise<FetchedPublicPage> {
  let current = new URL(rawUrl);
  const redirectChain: Array<{ url: string; status: number; location?: string }> = [];
  const visited = new Set<string>();

  for (let i = 0; i <= MAX_REDIRECTS; i += 1) {
    if (visited.has(current.href)) throw new Error('Redirect loop.');
    visited.add(current.href);
    const target = await validate(current.href);
    const res = await pinnedGetRequest(target, REQUEST_TIMEOUT_MS);
    const loc = res.headers.location;
    if ([301, 302, 303, 307, 308].includes(res.status) && loc) {
      if (i === MAX_REDIRECTS) throw new Error('Too many redirects.');
      redirectChain.push({ url: current.href, status: res.status, location: loc });
      current = new URL(loc, current);
      continue;
    }
    return {
      url: rawUrl,
      finalUrl: current.href,
      status: res.status,
      headers: res.headers,
      html: res.body,
      redirectChain,
    };
  }
  throw new Error('Too many redirects.');
}

export async function runPublicSearchAudit(
  rawUrl: string,
  validate: (u: string) => Promise<ValidatedUrlTarget> = validateAndPinUrlTarget,
) {
  const entryPage = await fetchPinnedPage(rawUrl, validate);
  const origin = new URL(entryPage.finalUrl).origin;

  const [robotsRes, llmsRes] = await Promise.all([
    fetchPinnedPage(`${origin}/robots.txt`, validate).catch(() => null),
    fetchPinnedPage(`${origin}/llms.txt`, validate).catch(() => null),
  ]);

  const signals = extractHtmlSignals(entryPage.html, entryPage.finalUrl);
  const candidateUrls = Array.from(
    new Set(
      signals.internalLinks
        .filter((link) => {
          try {
            const parsed = new URL(link);
            return parsed.origin === origin && !parsed.search && parsed.href !== entryPage.finalUrl;
          } catch {
            return false;
          }
        })
        .slice(0, MAX_PAGES - 1),
    ),
  );

  const extraPages = await Promise.all(
    candidateUrls.map((u) => fetchPinnedPage(u, validate).catch(() => null)),
  );
  const pages = [entryPage, ...extraPages.filter((p): p is FetchedPublicPage => Boolean(p))];

  return buildPublicSearchReport({
    id: randomUUID(),
    requestedUrl: rawUrl,
    pages,
    robotsRaw: robotsRes && robotsRes.status === 200 ? robotsRes.html : null,
    hasLlmsTxt: Boolean(llmsRes && llmsRes.status === 200 && llmsRes.html.trim().length > 0),
  });
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'METHOD_NOT_ALLOWED' });
  }

  const action = String(req.query.action || '').trim();
  if (action === 'contact') {
    const body = (typeof req.body === 'object' && req.body ? req.body : {}) as Record<string, unknown>;
    const name = String(body.name || '').trim();
    const email = String(body.email || '').trim();
    const domain = String(body.domain || '').trim();
    const auditId = String(body.auditId || '').trim();
    const consent = body.consent === true;
    if (!name || !email.includes('@') || !domain || !auditId || !consent) {
      return res.status(400).json({ error: 'INVALID_CONTACT_PAYLOAD' });
    }
    const ingestUrl = process.env.CONSOLE_LEAD_INGEST_URL?.trim() || 'https://console.yesode.com/api/crm/ingest-lead';
    const ingestSecret = process.env.INTERNAL_LEAD_INGEST_SECRET?.trim();
    if (!ingestSecret) {
      return res.status(503).json({ error: 'LEAD_CHANNEL_UNAVAILABLE' });
    }
    const upstream = await fetch(ingestUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-internal-secret': ingestSecret,
      },
      body: JSON.stringify({
        source: 'labs_search_intelligence',
        fullName: name,
        email,
        companyName: String(body.company || domain).trim(),
        website: domain,
        notes: `Public Search Audit ${auditId}: ${String(body.summary || '').slice(0, 500)}`,
      }),
      signal: AbortSignal.timeout(5000),
    }).catch(() => null);

    if (!upstream || !upstream.ok) {
      return res.status(502).json({ error: 'LEAD_FORWARD_FAILED' });
    }
    return res.status(201).json({ ok: true, auditId });
  }

  if (process.env.PUBLIC_SEARCH_AUDIT_ENABLED !== '1') {
    return res.status(503).json({ error: 'UNAVAILABLE' });
  }

  if (!String(req.headers['content-type'] || '').toLowerCase().startsWith('application/json')) {
    return res.status(415).json({ error: 'INVALID_CONTENT_TYPE' });
  }

  const url = req.body?.url;
  if (typeof url !== 'string' || url.length > 2048) {
    return res.status(400).json({ error: 'INVALID_URL' });
  }

  try {
    if (!(await reserveSearchQuota(req))) {
      res.setHeader('Retry-After', '3600');
      return res.status(429).json({ error: 'QUOTA_EXCEEDED' });
    }
  } catch {
    return res.status(503).json({ error: 'UNAVAILABLE' });
  }

  try {
    const report = await runPublicSearchAudit(url);
    return res.status(200).json(report);
  } catch {
    return res.status(422).json({ error: 'AUDIT_FAILED' });
  }
}
