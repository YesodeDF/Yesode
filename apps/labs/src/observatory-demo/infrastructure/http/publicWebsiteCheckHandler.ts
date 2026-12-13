import { createHmac } from 'node:crypto';
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { inspectWebsite } from '../PinnedWebsiteInspector.ts';

const QUOTA_SCRIPT = `
local user = tonumber(redis.call('GET', KEYS[1]) or '0')
local total = tonumber(redis.call('GET', KEYS[2]) or '0')
if user >= 5 or total >= 100 then return 0 end
if redis.call('INCR', KEYS[1]) == 1 then redis.call('EXPIRE', KEYS[1], 120) end
if redis.call('INCR', KEYS[2]) == 1 then redis.call('EXPIRE', KEYS[2], 172800) end
return 1
`;

async function reserveQuota(req: VercelRequest): Promise<boolean> {
  const endpoint = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!endpoint || !token) throw new Error('Quota backend unavailable.');
  const forwarded = req.headers['x-vercel-forwarded-for'];
  const ip = process.env.VERCEL === '1' && typeof forwarded === 'string'
    ? forwarded.split(',')[0].trim()
    : req.socket.remoteAddress || 'unknown';
  const fingerprint = createHmac('sha256', token).update(ip).digest('hex');
  const minute = Math.floor(Date.now() / 60000);
  const day = Math.floor(Date.now() / 86400000);
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: JSON.stringify(['EVAL', QUOTA_SCRIPT, '2', 'observatory:public:ip:' + fingerprint + ':' + minute, 'observatory:public:day:' + day]),
    signal: AbortSignal.timeout(2000),
    redirect: 'error',
  });
  if (!response.ok) throw new Error('Quota backend unavailable.');
  const data = await response.json() as { result?: number; error?: string };
  if (data.error || (data.result !== 0 && data.result !== 1)) throw new Error('Quota backend unavailable.');
  return data.result === 1;
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'METHOD_NOT_ALLOWED' });
  }
  if (process.env.PUBLIC_WEBSITE_CHECK_ENABLED !== '1') return res.status(503).json({ error: 'UNAVAILABLE' });
  if (!String(req.headers['content-type'] || '').startsWith('application/json')) return res.status(415).json({ error: 'INVALID_CONTENT_TYPE' });
  const url = req.body?.url;
  if (typeof url !== 'string' || url.length > 2048) return res.status(400).json({ error: 'INVALID_URL' });
  try {
    if (!await reserveQuota(req)) {
      res.setHeader('Retry-After', '60');
      return res.status(429).json({ error: 'QUOTA_EXCEEDED' });
    }
  } catch {
    return res.status(503).json({ error: 'UNAVAILABLE' });
  }
  try {
    return res.status(200).json(await inspectWebsite(url));
  } catch {
    return res.status(422).json({ error: 'INSPECTION_FAILED' });
  }
}
