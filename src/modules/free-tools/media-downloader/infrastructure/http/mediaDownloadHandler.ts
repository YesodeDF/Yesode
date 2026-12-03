import type { VercelRequest, VercelResponse } from '@vercel/node';
import { InMemoryRateLimiter } from '../../../../security/infrastructure/InMemoryRateLimiter.ts';
import { resolveClientIp } from '../../../../security/infrastructure/ClientIpResolver.ts';
import { RateLimitExceededError } from '../../../../security/domain/SecurityErrors.ts';
import { applyPublicCors } from '../../../../security/infrastructure/CorsPolicy.ts';
import { MediaSourceUrl } from '../../domain/value-objects/MediaSourceUrl.ts';
import {
  MediaCompatibilityProfile,
  type DownloadFormat,
  type DownloadProfile,
} from '../../domain/value-objects/MediaCompatibilityProfile.ts';
import { MediaDomainError } from '../../domain/exceptions/MediaErrors.ts';
import { ServerlessMediaExtractor } from '../ServerlessMediaExtractor.ts';

const MAX_PROXY_BYTES = 4 * 1024 * 1024;
const VALID_FORMATS = new Set<DownloadFormat>(['video_muxed', 'audio_only', 'video_only', 'gif']);
const VALID_PROFILES = new Set<DownloadProfile>(['compatibility', 'whatsapp_4k', 'studio_max']);

function sanitizeFileName(title: string, extension: string): string {
  const base = title
    .replace(/[^\w\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .slice(0, 64);
  return `${base || 'yesode-media'}.${extension}`;
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const { origin, originAllowed } = applyPublicCors(
    req,
    res,
    'GET,POST,OPTIONS',
    'Content-Type, X-Requested-With'
  );

  if (req.method === 'OPTIONS') {
    return res.status(origin && !originAllowed ? 403 : 200).end();
  }

  if (origin && !originAllowed) {
    return res.status(403).json({ error: 'Origin not allowed.' });
  }

  if (req.method !== 'GET' && req.method !== 'POST') {
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  try {
    InMemoryRateLimiter.getInstance().check(resolveClientIp(req), 'media_download', 15, 60);

    const payload =
      req.method === 'POST'
        ? ((req.body || {}) as Record<string, unknown>)
        : (req.query as Record<string, unknown>);

    const rawUrl = String(payload.url || '');
    const rawFormat = String(payload.format || 'video_muxed') as DownloadFormat;
    const rawProfile = String(
      payload.profile || MediaCompatibilityProfile.DEFAULT_PROFILE
    ) as DownloadProfile;

    const format: DownloadFormat = VALID_FORMATS.has(rawFormat) ? rawFormat : 'video_muxed';
    const profile: DownloadProfile = VALID_PROFILES.has(rawProfile)
      ? rawProfile
      : MediaCompatibilityProfile.DEFAULT_PROFILE;

    const sourceUrl = MediaSourceUrl.create(rawUrl);
    const resolved = await ServerlessMediaExtractor.resolveStream(sourceUrl.url, format, profile);

    const { buffer, exceededLimit } = await ServerlessMediaExtractor.fetchBufferWithLimit(
      resolved,
      MAX_PROXY_BYTES
    );

    if (exceededLimit || !buffer) {
      if (resolved.browserDirectSafe) {
        return res.status(200).json({
          ok: true,
          directUrl: resolved.streamUrl,
          filename: sanitizeFileName(resolved.title, resolved.extension),
          contentType: resolved.contentType,
        });
      }
      return res.status(413).json({
        error: 'Media file exceeds serverless proxy size limit.',
      });
    }

    const filename = sanitizeFileName(resolved.title, resolved.extension);
    res.setHeader('Content-Type', resolved.contentType);
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Content-Length', String(buffer.length));
    return res.status(200).send(buffer);
  } catch (err: unknown) {
    if (err instanceof RateLimitExceededError) {
      return res.status(429).json({ error: err.message });
    }
    if (err instanceof MediaDomainError) {
      return res.status(400).json({ error: err.message });
    }
    const message = err instanceof Error ? err.message : 'Failed to download media.';
    return res.status(502).json({ error: message });
  }
}
