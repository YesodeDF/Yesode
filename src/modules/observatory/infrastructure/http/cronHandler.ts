import crypto from 'crypto';
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { getObservatoryRuntime } from '../../application/ObservatoryContainer.ts';
import { AdminHostGuard } from '../../../security/infrastructure/AdminHostGuard.ts';
import { handleObservatoryHttpError, parseJsonBody } from './httpUtils.ts';

function verifyCronSecret(req: VercelRequest): boolean {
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

export async function handleCron(req: VercelRequest, res: VercelResponse) {
  if (AdminHostGuard.isPreviewBlocked()) {
    return res.status(403).json({
      error: 'Cron execution is disabled in Preview environments.',
    });
  }
  if (req.method !== 'POST' && req.method !== 'GET') {
    return res.status(405).json({ error: 'Method Not Allowed' });
  }
  if (!verifyCronSecret(req)) {
    return res.status(401).json({ error: 'Unauthorized cron execution' });
  }

  const runtime = getObservatoryRuntime();
  await runtime.ensureSchemaReady();
  const body = parseJsonBody(req);
  const expectedAt =
    typeof body?.expectedAt === 'string' ? body.expectedAt : new Date().toISOString();

  const summary = await runtime.runScheduledChecks.execute({
    schedulerSource: 'github_actions',
    triggerType: 'scheduled',
    expectedAt,
  });

  return res.status(200).json({ ok: true, ...summary });
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  res.setHeader('X-Content-Type-Options', 'nosniff');

  try {
    return await handleCron(req, res);
  } catch (err: unknown) {
    return handleObservatoryHttpError(res, err);
  }
}
