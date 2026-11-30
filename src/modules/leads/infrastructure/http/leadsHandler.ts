import type { VercelRequest, VercelResponse } from '@vercel/node';
import { Resend } from 'resend';
import dotenv from 'dotenv';
import { Lead } from '../../domain/Lead.ts';
import { DomainError } from '../../domain/LeadErrors.ts';
import { InMemoryRateLimiter } from '../../../security/infrastructure/InMemoryRateLimiter.ts';
import { resolveClientIp } from '../../../security/infrastructure/ClientIpResolver.ts';
import { BotTrapValidator } from '../../../security/domain/BotTrapValidator.ts';
import { HtmlSanitizer } from '../../../security/infrastructure/HtmlSanitizer.ts';
import { SecurityError, RateLimitExceededError } from '../../../security/domain/SecurityErrors.ts';

dotenv.config();

const rateLimiter = InMemoryRateLimiter.getInstance();

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const origin = String(req.headers.origin || '').trim();
  const prodOrigins = ['https://yesode.com', 'https://yesode.com.br'];
  const devOrigins = ['http://localhost:5173', 'http://localhost:3000', 'http://localhost:3001'];
  const allowedOrigins =
    process.env.VERCEL_ENV === 'production' ? prodOrigins : [...prodOrigins, ...devOrigins];

  res.setHeader('Vary', 'Origin');
  if (allowedOrigins.includes(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
  } else {
    res.setHeader('Access-Control-Allow-Origin', 'https://yesode.com');
  }

  res.setHeader('Access-Control-Allow-Credentials', 'true');
  res.setHeader('Access-Control-Allow-Methods', 'POST,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-Client-Timestamp, X-Requested-With');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method Not Allowed. Use POST.' });
  }

  const clientIp = resolveClientIp(req);

  try {
    rateLimiter.check(clientIp, 'leads_submit_burst', 3, 60);
    rateLimiter.check(clientIp, 'leads_submit_hourly', 10, 3600);

    const honeypot = req.body?.website_url || req.body?.honeypot;
    const clientTimestamp = parseInt((req.headers['x-client-timestamp'] as string) || '0', 10);
    const submitTimeDeltaMs = clientTimestamp > 0 ? Date.now() - clientTimestamp : undefined;
    BotTrapValidator.validate({ honeypot, submitTimeDeltaMs });

    let lead: Lead;
    try {
      lead = Lead.create(req.body);
    } catch (err: unknown) {
      if (err instanceof DomainError) {
        return res.status(400).json({ success: false, code: err.code, message: err.message });
      }
      return res.status(400).json({ success: false, message: 'Invalid lead payload.' });
    }

    const safeName = HtmlSanitizer.escape(lead.name);
    const safeCompany = HtmlSanitizer.escape(lead.company);
    const safeEmail = HtmlSanitizer.escape(lead.email.value);
    const attrRaw = req.body?.attribution;
    const safeAttribution =
      attrRaw && typeof attrRaw === 'object' && typeof attrRaw.source === 'string'
        ? `${HtmlSanitizer.escape(String(attrRaw.source).slice(0, 60))} · ${HtmlSanitizer.escape(String(attrRaw.campaign || 'footer').slice(0, 60))}`
        : null;
    const timestamp = new Date().toLocaleString('en-US', { timeZone: 'America/Sao_Paulo' });

    const resendApiKey = (process.env.RESEND_API_KEY || '').trim();
    if (!resendApiKey) {
      return res.status(503).json({
        success: false,
        message: 'Email delivery service is not configured on the server.',
      });
    }
    const resend = new Resend(resendApiKey);

    await Promise.all([
      resend.emails.send({
        from: 'Yesode Gateway <leads@yesode.com>',
        to: ['filipe@yesode.com', 'davi@yesode.com'],
        subject: `[YESODE B2B] New High-Ticket Lead: ${safeCompany}`,
        html: `
          <div style="font-family: monospace; font-size: 14px; max-width: 600px;">
            <strong style="color: #C4A962;">[ New Lead Detected ]</strong><br/><br/>
            Name:&emsp;&emsp;${safeName}<br/>
            Email:&emsp;&nbsp;${safeEmail}<br/>
            Company:&nbsp;${safeCompany}<br/>
            ${safeAttribution ? `Origin:&emsp;&nbsp;Powered by Yesode (${safeAttribution})<br/>` : ''}
            Time:&emsp;&emsp;${timestamp}<br/><br/>
            <em>Via Protected API Gateway</em>
          </div>
        `,
      }),
      resend.emails.send({
        from: 'Yesode Engineering <hello@yesode.com>',
        to: lead.email.value,
        subject: 'Mapping your corporate software architecture',
        text: `Hello ${lead.name},\n\nWe have received your strategic consultation request for ${lead.company}.\n\nOne of our founding engineers is reviewing your context and will reach out directly to propose the architecture for your next step.\n\nBest regards,\n\nYesode Engineering Team\nyesode.com`,
      }),
    ]);

    return res.status(200).json({ success: true, message: 'Lead routing completed.' });
  } catch (error: unknown) {
    if (error instanceof RateLimitExceededError) {
      res.setHeader('Retry-After', error.retryAfterSeconds);
      return res.status(429).json({
        success: false,
        message: error.message,
        retryAfter: error.retryAfterSeconds,
      });
    }
    if (error instanceof SecurityError) {
      return res.status(403).json({ success: false, message: error.message });
    }
    console.error('API /leads Gateway Exception:', error instanceof Error ? error.message : error);
    return res.status(500).json({ success: false, message: 'Service temporarily unavailable.' });
  }
}
