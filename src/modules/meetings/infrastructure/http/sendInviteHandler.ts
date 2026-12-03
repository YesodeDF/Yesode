import type { VercelRequest, VercelResponse } from '@vercel/node';
import nodemailer from 'nodemailer';
import { Resend } from 'resend';
import dotenv from 'dotenv';
import { z } from 'zod';
import { InMemoryRateLimiter } from '../../../security/infrastructure/InMemoryRateLimiter.ts';
import { resolveClientIp } from '../../../security/infrastructure/ClientIpResolver.ts';
import { AdminAuthGuard } from '../../../security/infrastructure/AdminAuthGuard.ts';
import { AdminHostGuard } from '../../../security/infrastructure/AdminHostGuard.ts';
import { AdminCookieSessionManager } from '../../../observatory/infrastructure/security/AdminCookieSessionManager.ts';
import { getObservatoryRuntime } from '../../../observatory/application/ObservatoryContainer.ts';
import {
  SecurityError,
  RateLimitExceededError,
  UnauthorizedError,
} from '../../../security/domain/SecurityErrors.ts';

dotenv.config();

const rateLimiter = InMemoryRateLimiter.getInstance();

const inviteSchema = z.object({
  to: z.string().trim().email().max(200),
  cc: z.string().trim().email().max(200).optional(),
  subject: z.string().trim().min(1).max(200),
  html: z.string().min(1).max(65536),
});

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const origin = String(req.headers.origin || '').trim().replace(/\/+$/, '');
  const strictConsoleOnly = AdminHostGuard.isStrictModeEnabled();
  const extraHosts = (process.env.ADMIN_ALLOWED_HOSTS || '')
    .split(',')
    .map((h) => h.trim().toLowerCase())
    .filter(Boolean)
    .map((h) => (h.startsWith('http') ? h : `https://${h}`));

  const prodOrigins = strictConsoleOnly
    ? ['https://console.yesode.com', ...extraHosts]
    : [
        'https://console.yesode.com',
        'https://admin.yesode.com',
        'https://yesode.com',
        'https://yesode.com.br',
        ...extraHosts,
      ];
  const devOrigins = [
    'http://localhost:5173',
    'http://localhost:5174',
    'http://localhost:5175',
    'http://localhost:3000',
    'http://localhost:3001',
    'http://console.localhost:5173',
  ];
  const allowedOrigins =
    process.env.VERCEL_ENV === 'production' ? prodOrigins : [...prodOrigins, ...devOrigins];

  res.setHeader('Vary', 'Origin');
  if (origin && allowedOrigins.includes(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Credentials', 'true');
  }
  res.setHeader('Access-Control-Allow-Methods', 'POST,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-Requested-With');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');

  if (req.method === 'OPTIONS') {
    if (origin && !allowedOrigins.includes(origin)) {
      return res.status(403).end();
    }
    return res.status(200).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method Not Allowed. Use POST.' });
  }

  if (!AdminHostGuard.isAllowed(req)) {
    return res.status(403).json({ error: 'Administrative endpoint restricted to Console host.' });
  }

  if (!AdminCookieSessionManager.verifyOriginForMutation(req)) {
    return res.status(403).json({ error: 'Invalid request origin (CSRF protection).' });
  }

  const clientIp = resolveClientIp(req);

  try {
    const runtime = getObservatoryRuntime();
    await runtime.ensureSchemaReady();
    await AdminAuthGuard.verifyAdminRequest(req, runtime.storage, runtime.buffer);

    rateLimiter.check(clientIp, 'invite_send_burst', 5, 60);

    const parsed = inviteSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid invitation payload.' });
    }
    const { to, cc, subject, html } = parsed.data;

    const resendKey = (process.env.RESEND_API_KEY || '').trim();
    if (resendKey) {
      const resend = new Resend(resendKey);
      const fromAddr = (
        process.env.OBSERVATORY_ALERT_FROM || 'Yesode Engineering <hello@yesode.com>'
      ).trim();
      const sendRes = await resend.emails.send({
        from: fromAddr,
        to,
        ...(cc ? { cc } : {}),
        subject,
        html,
      });
      if (sendRes.error) {
        console.error('Resend invite error:', sendRes.error.message);
        return res.status(502).json({ error: 'Email provider failed to send invitation.' });
      }
      return res.status(200).json({ success: true, message: 'Invitation sent successfully.' });
    }

    if (!process.env.GMAIL_USER || !process.env.GMAIL_APP_PASSWORD) {
      return res.status(503).json({ error: 'Email delivery service is not configured.' });
    }

    const transporter = nodemailer.createTransport({
      service: 'gmail',
      auth: {
        user: process.env.GMAIL_USER,
        pass: process.env.GMAIL_APP_PASSWORD,
      },
      logger: false,
      debug: false,
    });

    await transporter.sendMail({
      from: `"Yesode" <${process.env.GMAIL_USER}>`,
      to,
      cc,
      subject,
      html,
    });

    return res.status(200).json({ success: true, message: 'Invitation sent successfully.' });
  } catch (error: unknown) {
    if (error instanceof UnauthorizedError) {
      return res.status(401).json({ success: false, error: error.message });
    }
    if (error instanceof RateLimitExceededError) {
      res.setHeader('Retry-After', error.retryAfterSeconds);
      return res.status(429).json({ success: false, error: error.message });
    }
    if (error instanceof SecurityError) {
      return res.status(403).json({ success: false, error: error.message });
    }
    console.error(
      'Serverless error sending meeting invite:',
      error instanceof Error ? error.message : error
    );
    return res.status(500).json({ error: 'Failed to send meeting invitation.' });
  }
}
