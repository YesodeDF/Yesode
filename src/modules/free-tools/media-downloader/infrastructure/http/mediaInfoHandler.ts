import type { VercelRequest, VercelResponse } from '@vercel/node';
import { InMemoryRateLimiter } from '../../../../security/infrastructure/InMemoryRateLimiter.ts';
import { RateLimitExceededError } from '../../../../security/domain/SecurityErrors.ts';
import { MediaSourceUrl } from '../../domain/value-objects/MediaSourceUrl.ts';
import { MediaDomainError } from '../../domain/exceptions/MediaErrors.ts';
import { ServerlessMediaExtractor } from '../ServerlessMediaExtractor.ts';

function getClientIp(req: VercelRequest): string {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string') {
    return fwd.split(',')[0].trim();
  }
  return req.socket?.remoteAddress || 'unknown';
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'GET' && req.method !== 'POST') {
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  try {
    InMemoryRateLimiter.getInstance().check(getClientIp(req), 'media_info', 25, 60);

    const rawUrl =
      req.method === 'POST'
        ? String((req.body as Record<string, unknown>)?.url || '')
        : String(req.query?.url || '');

    const sourceUrl = MediaSourceUrl.create(rawUrl);
    const info = await ServerlessMediaExtractor.getInfo(sourceUrl.url);

    return res.status(200).json({
      ok: true,
      platform: sourceUrl.platform,
      ...info,
    });
  } catch (err: unknown) {
    if (err instanceof RateLimitExceededError) {
      return res.status(429).json({ error: err.message });
    }
    if (err instanceof MediaDomainError) {
      return res.status(400).json({ error: err.message });
    }
    const message = err instanceof Error ? err.message : 'Failed to inspect media URL.';
    return res.status(502).json({ error: message });
  }
}
