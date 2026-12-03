import crypto from 'crypto';
import type { VercelRequest, VercelResponse } from '@vercel/node';
import {
  detectNeonDatabaseEnvKey,
  getObservatoryRuntime,
  getTelemetryBuffer,
  tryGetObservatoryStorage,
} from '../../application/ObservatoryContainer.ts';
import { HmacRequestVerifier } from '../../infrastructure/security/HmacRequestVerifier.ts';

function verifyCronBearer(req: VercelRequest): boolean {
  const expected = (
    process.env.OBSERVATORY_CRON_SECRET ||
    process.env.CRON_SECRET ||
    ''
  ).trim();
  if (!expected) return false;
  const auth = String(req.headers.authorization || '');
  const token = auth.startsWith('Bearer ') ? auth.slice(7).trim() : auth.trim();
  if (!token) return false;
  const h1 = crypto.createHash('sha256').update(token).digest();
  const h2 = crypto.createHash('sha256').update(expected).digest();
  return crypto.timingSafeEqual(h1, h2);
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  res.setHeader('X-Content-Type-Options', 'nosniff');

  if (req.method !== 'GET' && req.method !== 'HEAD') {
    return res.status(405).json({ status: 'error', error: 'Method Not Allowed' });
  }

  const probe = typeof req.query.probe === 'string' ? req.query.probe : '';
  const hasSignature = Boolean(req.headers['x-observatory-signature']);

  // 0. Protected config diagnostics probe (returns booleans and key names only, never secrets)
  if (probe === 'config') {
    if (!verifyCronBearer(req)) {
      return res.status(401).json({ status: 'error', error: 'Unauthorized config probe' });
    }

    const databaseEnvKey = detectNeonDatabaseEnvKey() || null;
    let databaseReachable = false;
    let hasAdmin = false;

    if (databaseEnvKey) {
      try {
        const runtime = getObservatoryRuntime();
        await runtime.ensureSchemaReady();
        const ping = await runtime.storage.ping();
        databaseReachable = ping.ok;
        if (ping.ok) {
          hasAdmin = await runtime.storage.hasActiveAdminUser();
        }
      } catch (err: unknown) {
        console.error('[health:config] Database check failed:', err instanceof Error ? err.message : err);
      }
    }

    const buffer = getTelemetryBuffer();
    return res.status(200).json({
      status: databaseReachable ? 'ok' : 'degraded',
      databaseEnvKey,
      databaseReachable,
      hasAdmin,
      sessionSecretConfigured: (process.env.OBSERVATORY_SESSION_SECRET || '').trim().length >= 32,
      setupTokenConfigured: (process.env.OBSERVATORY_SETUP_TOKEN || '').trim().length > 0,
      upstashConfigured: buffer.backendKind === 'upstash_redis',
      commit: process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) || null,
    });
  }

  // 1. Watchdog probe (reads Upstash Redis heartbeat -> 0.00 CU-h on Neon!)
  if (probe === 'watchdog') {
    const buffer = getTelemetryBuffer();
    if (buffer.backendKind === 'upstash_redis') {
      try {
        const lastOkEpoch = await buffer.getWatchdogHeartbeat();
        const staleSeconds = 70 * 60;
        const isHealthy = Boolean(
          lastOkEpoch && Math.floor(Date.now() / 1000) - lastOkEpoch <= staleSeconds
        );
        return res.status(isHealthy ? 200 : 503).json({
          status: isHealthy ? 'ok' : 'degraded',
          scheduler: isHealthy ? 'healthy' : 'stale',
          source: 'edge_buffer',
        });
      } catch {
        return res.status(503).json({ status: 'error', scheduler: 'buffer_unreachable' });
      }
    }

    const storage = tryGetObservatoryStorage();
    if (!storage) {
      return res.status(503).json({ status: 'degraded', scheduler: 'unconfigured' });
    }
    try {
      const [lastRun, settings] = await Promise.all([
        storage.getLastSchedulerRun(),
        storage.getSettings(),
      ]);
      const staleMs = settings.schedulerStaleMinutes * 60_000;
      const isHealthy = Boolean(lastRun && Date.now() - Date.parse(lastRun.startedAt) <= staleMs);
      return res.status(isHealthy ? 200 : 503).json({
        status: isHealthy ? 'ok' : 'degraded',
        scheduler: isHealthy ? 'healthy' : 'stale',
      });
    } catch {
      return res.status(503).json({ status: 'error', scheduler: 'unreachable' });
    }
  }

  // 2. Signed deep operational check from Yesode Observatory
  const surfaceService = process.env.YESODE_APP_SURFACE?.trim() || 'yesode';

  if (hasSignature) {
    const storage = tryGetObservatoryStorage();
    if (!storage) {
      return res.status(503).json({
        status: 'degraded',
        service: surfaceService,
        db: { status: 'error', latencyMs: 0, error: 'Database not configured' },
      });
    }

    const buffer = getTelemetryBuffer();
    const auth = await HmacRequestVerifier.verifyAndConsumeNonce({
      storage,
      buffer,
      serviceSlug: 'yesode',
      timestampHeader: String(req.headers['x-observatory-timestamp'] || ''),
      nonceHeader: String(req.headers['x-observatory-nonce'] || ''),
      signatureHeader: String(req.headers['x-observatory-signature'] || ''),
      rawBody: '',
    });

    if (!auth.ok) {
      return res.status(401).json({ status: 'error', error: 'Unauthorized deep probe' });
    }

    const dbPing = await storage.ping();
    return res.status(dbPing.ok ? 200 : 503).json({
      status: dbPing.ok ? 'online' : 'degraded',
      service: surfaceService,
      db: {
        status: dbPing.ok ? 'ok' : 'error',
        latencyMs: dbPing.latencyMs,
        error: dbPing.error || undefined,
      },
      storage: { status: 'not_applicable' },
      operatingMode: 'active',
      releaseVersion: process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) || null,
    });
  }

  // 3. Minimal public liveness probe (never wakes Neon Free compute)
  return res.status(200).json({
    status: 'ok',
    service: surfaceService,
    timestamp: new Date().toISOString(),
  });
}
