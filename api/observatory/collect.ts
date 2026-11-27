import type { VercelRequest, VercelResponse } from '@vercel/node';
import { z } from 'zod';
import { SERVICE_SLUGS } from '../../src/modules/observatory/domain/entities/ObservatoryTypes.ts';
import { IngestBrowserTelemetryUseCase } from '../../src/modules/observatory/application/IngestBrowserTelemetryUseCase.ts';
import {
  getTelemetryBuffer,
  tryGetObservatoryStorage,
} from '../../src/modules/observatory/application/ObservatoryContainer.ts';
import { InMemoryRateLimiter } from '../../src/modules/security/infrastructure/InMemoryRateLimiter.ts';

const MAX_BODY_BYTES = 8192;

const PROD_ALLOWED_ORIGINS = new Set([
  'https://yesode.com',
  'https://yesode.com.br',
  'https://moven-two.vercel.app',
  'https://see-you-woad.vercel.app',
  'https://wedding-kohl-omega.vercel.app',
]);

const DEV_ALLOWED_ORIGINS = new Set([
  'http://localhost:5173',
  'http://localhost:3000',
  'http://localhost:3001',
]);

function isOriginAllowed(origin: string): boolean {
  if (!origin) return false;
  if (PROD_ALLOWED_ORIGINS.has(origin)) return true;

  if (process.env.VERCEL_ENV !== 'production' && DEV_ALLOWED_ORIGINS.has(origin)) {
    return true;
  }

  const extra = [
    process.env.MOVEN_BASE_URL,
    process.env.SEE_YOU_BASE_URL,
    process.env.WEDDING_BASE_URL,
    process.env.YESODE_BASE_URL,
  ]
    .filter(Boolean)
    .map((u) => String(u).trim().replace(/\/+$/, ''));

  return extra.includes(origin);
}

const collectSchema = z.object({
  service: z.enum(SERVICE_SLUGS),
  kind: z.enum(['pageview', 'browser_error', 'ux_diagnostic']),
  route: z.string().min(1).max(300),
  referrer: z.string().max(400).nullable().optional(),
  campaign: z
    .object({
      utm_source: z.string().max(80).optional(),
      utm_medium: z.string().max(80).optional(),
      utm_campaign: z.string().max(80).optional(),
      qr: z.string().max(80).optional(),
      ref: z.string().max(80).optional(),
    })
    .optional(),
  environment: z.enum(['production', 'preview', 'development']).optional(),
  release: z.string().max(64).nullable().optional(),
  error: z
    .object({
      name: z.string().max(120).optional(),
      message: z.string().max(1000).optional(),
      stack: z.string().max(4000).nullable().optional(),
      severity: z.enum(['info', 'warning', 'error', 'critical']).optional(),
      diagnosticCode: z.string().max(80).optional(),
      meta: z.record(z.string(), z.union([z.string(), z.number(), z.boolean(), z.null()])).optional(),
    })
    .optional(),
});

const l1Limiter = InMemoryRateLimiter.getInstance();

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const origin = String(req.headers.origin || '').trim();
  const originAllowed = isOriginAllowed(origin);

  // Strict CORS spec: never '*', never reflect unknown origins, never Allow-Credentials
  res.setHeader('Vary', 'Origin');
  if (originAllowed) {
    res.setHeader('Access-Control-Allow-Origin', origin);
  }
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('Access-Control-Max-Age', '86400');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'no-store');

  if (req.method === 'OPTIONS') {
    if (origin && !originAllowed) {
      return res.status(403).end();
    }
    return res.status(204).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  const contentLength = Number(req.headers['content-length'] || 0);
  if (contentLength > MAX_BODY_BYTES) {
    return res.status(413).json({ error: 'Payload excede o limite de 8 KB.' });
  }

  const clientIp =
    (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() ||
    req.socket?.remoteAddress ||
    '127.0.0.1';

  try {
    l1Limiter.check(clientIp, 'observatory_collect_l1', 90, 60);
  } catch {
    return res.status(429).json({ accepted: false, reason: 'rate_limited_l1' });
  }

  // Supports both application/json (fetch keepalive) and text/plain JSON (navigator.sendBeacon)
  let parsedBody: unknown = req.body;
  if (typeof parsedBody === 'string') {
    if (Buffer.byteLength(parsedBody, 'utf8') > MAX_BODY_BYTES) {
      return res.status(413).json({ error: 'Payload excede o limite de 8 KB.' });
    }
    try {
      parsedBody = JSON.parse(parsedBody);
    } catch {
      return res.status(400).json({ error: 'JSON inválido.' });
    }
  } else if (parsedBody && Buffer.byteLength(JSON.stringify(parsedBody), 'utf8') > MAX_BODY_BYTES) {
    return res.status(413).json({ error: 'Payload excede o limite de 8 KB.' });
  }

  const validation = collectSchema.safeParse(parsedBody);
  if (!validation.success) {
    return res.status(400).json({ error: 'Payload de telemetria inválido.' });
  }

  try {
    const buffer = getTelemetryBuffer();
    const fallbackStorage =
      buffer.backendKind === 'upstash_redis' ? null : tryGetObservatoryStorage();
    const useCase = new IngestBrowserTelemetryUseCase(buffer, fallbackStorage);

    const result = await useCase.execute({
      payload: validation.data,
      clientIp,
      userAgent: String(req.headers['user-agent'] || ''),
      countryCode: (req.headers['x-vercel-ip-country'] as string) || null,
      secFetchSite: req.headers['sec-fetch-site'] as string | undefined,
    });

    if (!result.accepted && result.reason === 'rate_limited') {
      return res.status(429).json(result);
    }
    return res.status(202).json(result);
  } catch (err: unknown) {
    console.error('[Observatory Collect Error]:', err instanceof Error ? err.message : err);
    return res.status(503).json({ accepted: false, reason: 'collector_unavailable' });
  }
}
