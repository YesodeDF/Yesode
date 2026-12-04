import type { VercelRequest, VercelResponse } from '@vercel/node';
import { z } from 'zod';
import { SERVICE_SLUGS, type ServiceSlug } from '../../domain/entities/ObservatoryTypes.ts';
import { IngestBrowserTelemetryUseCase } from '../../application/IngestBrowserTelemetryUseCase.ts';
import {
  getTelemetryBuffer,
  tryGetObservatoryStorage,
} from '../../application/ObservatoryContainer.ts';
import { PrivacySanitizer } from '../../domain/services/PrivacySanitizer.ts';
import { CollectTokenManager } from '../security/CollectTokenManager.ts';
import { InMemoryRateLimiter } from '@yesode/shared/http-security';

const MAX_BODY_BYTES = 6144;
const MAX_PAGEVIEW_BYTES = 4096;

const PROD_ALLOWED_ORIGINS = new Set([
  'https://yesode.com',
  'https://yesode.com.br',
  'https://labs.yesode.com',
  'https://console.yesode.com',
  'https://moven-two.vercel.app',
  'https://see-you-woad.vercel.app',
  'https://wedding-kohl-omega.vercel.app',
]);

const DEV_ALLOWED_ORIGINS = new Set([
  'http://localhost:5173',
  'http://localhost:5174',
  'http://localhost:5175',
  'http://localhost:3000',
  'http://localhost:3001',
  'http://labs.localhost:5173',
  'http://console.localhost:5173',
]);

const SERVICE_ORIGINS: Record<ServiceSlug, string[]> = {
  yesode: ['https://yesode.com', 'https://yesode.com.br'],
  'yesode-labs': ['https://labs.yesode.com'],
  'yesode-console': ['https://console.yesode.com'],
  'yesode-portal': ['https://portal.yesode.com'],
  moven: ['https://moven-two.vercel.app'],
  'see-you': ['https://see-you-woad.vercel.app'],
  'wedding-web': ['https://wedding-kohl-omega.vercel.app'],
  'wedding-photos': ['https://wedding-kohl-omega.vercel.app'],
};

function getAllowedOriginsForService(service: ServiceSlug): Set<string> {
  const allowed = new Set(SERVICE_ORIGINS[service] || []);
  const envMap: Partial<Record<ServiceSlug, string | undefined>> = {
    yesode: process.env.YESODE_BASE_URL,
    'yesode-labs': process.env.LABS_BASE_URL,
    'yesode-console': process.env.CONSOLE_BASE_URL,
    'yesode-portal': process.env.PORTAL_BASE_URL,
    moven: process.env.MOVEN_BASE_URL,
    'see-you': process.env.SEE_YOU_BASE_URL,
    'wedding-web': process.env.WEDDING_BASE_URL,
    'wedding-photos': process.env.WEDDING_BASE_URL,
  };
  const extra = (envMap[service] || '').trim().replace(/\/+$/, '');
  if (extra) allowed.add(extra);
  if (process.env.VERCEL_ENV !== 'production') {
    for (const d of DEV_ALLOWED_ORIGINS) allowed.add(d);
  }
  return allowed;
}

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
    process.env.LABS_BASE_URL,
  ]
    .filter(Boolean)
    .map((u) => String(u).trim().replace(/\/+$/, ''));
  return extra.includes(origin);
}

function resolveRequestOrigin(req: VercelRequest): string {
  const rawOrigin = String(req.headers.origin || '').trim().replace(/\/+$/, '');
  if (rawOrigin) return rawOrigin;
  const rawReferer = String(req.headers.referer || '').trim();
  if (rawReferer) {
    try {
      return new URL(rawReferer).origin;
    } catch {
      return '';
    }
  }
  return '';
}

const collectSchema = z.object({
  service: z.enum(SERVICE_SLUGS),
  kind: z.enum(['pageview', 'browser_error', 'ux_diagnostic']),
  route: z.string().min(1).max(300),
  token: z.string().max(400).optional(),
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
      stack: z.string().max(2000).nullable().optional(),
      severity: z.enum(['info', 'warning', 'error', 'critical']).optional(),
      diagnosticCode: z.string().max(80).optional(),
      meta: z.record(z.string(), z.union([z.string(), z.number(), z.boolean(), z.null()])).optional(),
    })
    .optional(),
});

const l1Limiter = InMemoryRateLimiter.getInstance();

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const origin = String(req.headers.origin || '').trim().replace(/\/+$/, '');
  const originAllowed = isOriginAllowed(origin);

  // Strict CORS spec: never '*', never reflect unknown origins, never Allow-Credentials
  res.setHeader('Vary', 'Origin');
  if (originAllowed) {
    res.setHeader('Access-Control-Allow-Origin', origin);
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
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

  const clientIp =
    (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() ||
    req.socket?.remoteAddress ||
    '127.0.0.1';
  const visitorSecret = CollectTokenManager.getSecret();
  if (!visitorSecret) {
    return res.status(503).json({ accepted: false, reason: 'collector_unconfigured' });
  }

  const utcDate = new Date().toISOString().slice(0, 10);
  const ipRateHash = PrivacySanitizer.computeDailyIpRateHash(visitorSecret, clientIp, utcDate);
  const userAgent = String(req.headers['user-agent'] || '');
  const effectiveOrigin = resolveRequestOrigin(req);

  if (req.method === 'GET') {
    const svcRaw = String(req.query?.service || '').trim();
    if (!(SERVICE_SLUGS as readonly string[]).includes(svcRaw)) {
      return res.status(400).json({ error: 'Serviço inválido.' });
    }
    const serviceSlug = svcRaw as ServiceSlug;
    const serviceOrigins = getAllowedOriginsForService(serviceSlug);
    if (!effectiveOrigin || !serviceOrigins.has(effectiveOrigin)) {
      return res.status(403).json({ error: 'Origem não autorizada para este serviço.' });
    }

    try {
      l1Limiter.check(ipRateHash, 'observatory_token_l1', 30, 60);
    } catch {
      return res.status(429).json({ error: 'rate_limited_l1' });
    }

    const issued = CollectTokenManager.issueToken({
      serviceSlug,
      origin: effectiveOrigin,
      userAgent,
    });
    if (!issued) {
      return res.status(503).json({ error: 'collector_unconfigured' });
    }
    return res.status(200).json(issued);
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  const contentLength = Number(req.headers['content-length'] || 0);
  if (contentLength > MAX_BODY_BYTES) {
    return res.status(413).json({ error: 'Payload excede o limite de 6 KB.' });
  }

  try {
    l1Limiter.check(ipRateHash, 'observatory_collect_l1', 90, 60);
  } catch {
    return res.status(429).json({ accepted: false, reason: 'rate_limited_l1' });
  }

  // Supports both application/json (fetch keepalive) and text/plain JSON (navigator.sendBeacon)
  let parsedBody: unknown = req.body;
  let bodyByteSize = 0;
  if (typeof parsedBody === 'string') {
    bodyByteSize = Buffer.byteLength(parsedBody, 'utf8');
    if (bodyByteSize > MAX_BODY_BYTES) {
      return res.status(413).json({ error: 'Payload excede o limite de 6 KB.' });
    }
    try {
      parsedBody = JSON.parse(parsedBody);
    } catch {
      return res.status(400).json({ error: 'JSON inválido.' });
    }
  } else if (parsedBody) {
    bodyByteSize = Buffer.byteLength(JSON.stringify(parsedBody), 'utf8');
    if (bodyByteSize > MAX_BODY_BYTES) {
      return res.status(413).json({ error: 'Payload excede o limite de 6 KB.' });
    }
  }

  const validation = collectSchema.safeParse(parsedBody);
  if (!validation.success) {
    return res.status(400).json({ error: 'Payload de telemetria inválido.' });
  }

  if (validation.data.kind === 'pageview' && bodyByteSize > MAX_PAGEVIEW_BYTES) {
    return res.status(413).json({ error: 'Pageview excede o limite de 4 KB.' });
  }

  // Strict Origin <-> Service binding before touching Upstash/Neon
  const serviceOrigins = getAllowedOriginsForService(validation.data.service);
  if (!effectiveOrigin || !serviceOrigins.has(effectiveOrigin)) {
    return res.status(403).json({ accepted: false, reason: 'origin_service_mismatch' });
  }

  const tokenMode = (process.env.OBSERVATORY_COLLECT_TOKEN_MODE || 'enforce').trim().toLowerCase();
  const hasToken = Boolean(validation.data.token);
  if (tokenMode !== 'compat' || hasToken) {
    const tokenCheck = CollectTokenManager.verifyToken({
      token: validation.data.token,
      serviceSlug: validation.data.service,
      origin: effectiveOrigin,
      userAgent,
    });
    if (!tokenCheck.valid) {
      return res.status(403).json({ accepted: false, reason: tokenCheck.reason || 'invalid_token' });
    }
  }

  try {
    const buffer = getTelemetryBuffer();
    const fallbackStorage =
      buffer.backendKind === 'upstash_redis' ? null : tryGetObservatoryStorage();
    const useCase = new IngestBrowserTelemetryUseCase(buffer, fallbackStorage);

    const result = await useCase.execute({
      payload: validation.data,
      clientIp,
      userAgent,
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
