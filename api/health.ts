import type { VercelRequest, VercelResponse } from '@vercel/node';
import {
  getTelemetryBuffer,
  tryGetObservatoryStorage,
} from '../src/modules/observatory/application/ObservatoryContainer.ts';
import { HmacRequestVerifier } from '../src/modules/observatory/infrastructure/security/HmacRequestVerifier.ts';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  res.setHeader('X-Content-Type-Options', 'nosniff');

  if (req.method !== 'GET' && req.method !== 'HEAD') {
    return res.status(405).json({ status: 'error', error: 'Method Not Allowed' });
  }

  const probe = typeof req.query.probe === 'string' ? req.query.probe : '';
  const hasSignature = Boolean(req.headers['x-observatory-signature']);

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
  if (hasSignature) {
    const storage = tryGetObservatoryStorage();
    if (!storage) {
      return res.status(503).json({
        status: 'degraded',
        service: 'yesode',
        db: { status: 'error', latencyMs: 0, error: 'Database not configured' },
      });
    }

    const auth = await HmacRequestVerifier.verifyAndConsumeNonce({
      storage,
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
      service: 'yesode',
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
    timestamp: new Date().toISOString(),
  });
}
