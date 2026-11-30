import type { IncomingMessage } from 'http';

export function resolveClientIp(req: IncomingMessage): string {
  const realIp = (req.headers['x-real-ip'] as string)?.trim();
  const vercelIp = (req.headers['x-vercel-forwarded-for'] as string)?.split(',')[0]?.trim();
  const fwdIp = (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim();
  return realIp || vercelIp || fwdIp || req.socket?.remoteAddress || '127.0.0.1';
}
