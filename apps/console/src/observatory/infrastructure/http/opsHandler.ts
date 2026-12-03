import type { VercelRequest, VercelResponse } from '@vercel/node';
import { handleAdmin } from './adminHandler.ts';
import { handleCron } from './cronHandler.ts';
import { handleObservatoryHttpError } from './httpUtils.ts';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  res.setHeader('X-Content-Type-Options', 'nosniff');

  const route = String(req.query.route || 'admin');

  try {
    if (route === 'cron') {
      return await handleCron(req, res);
    }
    return await handleAdmin(req, res);
  } catch (err: unknown) {
    return handleObservatoryHttpError(res, err);
  }
}
