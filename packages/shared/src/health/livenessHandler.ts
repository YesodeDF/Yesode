import type { VercelRequest, VercelResponse } from '@vercel/node';

export default async function livenessHandler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  res.setHeader('X-Content-Type-Options', 'nosniff');

  if (req.method !== 'GET' && req.method !== 'HEAD') {
    return res.status(405).json({ status: 'error', error: 'Method Not Allowed' });
  }

  const surfaceService = process.env.YESODE_APP_SURFACE?.trim() || 'yesode';

  return res.status(200).json({
    status: 'ok',
    service: surfaceService,
    timestamp: new Date().toISOString(),
  });
}
