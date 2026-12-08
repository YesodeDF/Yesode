import crypto from 'crypto';
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { Resend } from 'resend';
import dotenv from 'dotenv';
import { Lead } from '../../domain/Lead.ts';
import { DomainError } from '../../domain/LeadErrors.ts';
import {
  applyPublicCors,
  BotTrapValidator,
  HtmlSanitizer,
  InMemoryRateLimiter,
  RateLimitExceededError,
  resolveClientIp,
  SecurityError,
} from '@yesode/shared/http-security';

dotenv.config();

const rateLimiter = InMemoryRateLimiter.getInstance();

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const { origin, originAllowed } = applyPublicCors(req, res, 'POST,OPTIONS');

  if (req.method === 'OPTIONS') {
    if (origin && !originAllowed) {
      return res.status(403).end();
    }
    return res.status(200).end();
  }

  if (origin && !originAllowed) {
    return res.status(403).json({ error: 'Origin not allowed.' });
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

    const ingestSecret = (
      process.env.INTERNAL_LEAD_INGEST_SECRET ||
      process.env.OBSERVATORY_CRON_SECRET ||
      ''
    ).trim();
    const ingestUrl = (
      process.env.CONSOLE_LEAD_INGEST_URL || 'https://console.yesode.com/api/crm/ingest-lead'
    ).trim();
    const rawIdem = String(req.headers['x-idempotency-key'] || '').trim();
    const hourBucket = new Date().toISOString().slice(0, 13);
    const idempotencyKey =
      rawIdem.length >= 8
        ? rawIdem.slice(0, 160)
        : crypto
            .createHash('sha256')
            .update(`${lead.email.value}:${lead.company}:${hourBucket}`)
            .digest('hex');

    let persistedLeadId: number | null = null;
    if (ingestSecret && ingestUrl) {
      const ingestRes = await fetch(ingestUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-lead-ingest-secret': ingestSecret,
        },
        body: JSON.stringify({
          idempotencyKey,
          name: lead.name,
          email: lead.email.value,
          companyName: lead.company,
          source: attrRaw?.source ? String(attrRaw.source).slice(0, 80) : 'site_form',
          utmSource: attrRaw?.source ? String(attrRaw.source).slice(0, 120) : undefined,
          utmCampaign: attrRaw?.campaign ? String(attrRaw.campaign).slice(0, 120) : undefined,
        }),
      }).catch(() => null);

      if (ingestRes && ingestRes.ok) {
        const ingestJson = (await ingestRes.json().catch(() => ({}))) as { leadId?: number };
        if (typeof ingestJson.leadId === 'number') {
          persistedLeadId = ingestJson.leadId;
        }
      }
    }

    const resendApiKey = (process.env.RESEND_API_KEY || '').trim();
    if (!resendApiKey) {
      if (persistedLeadId !== null) {
        await fetch(ingestUrl, {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            'x-lead-ingest-secret': ingestSecret,
          },
          body: JSON.stringify({
            leadId: persistedLeadId,
            emailDeliveryStatus: 'failed',
            emailDeliveryError: 'RESEND_API_KEY not configured',
          }),
        }).catch(() => {});
        return res.status(200).json({
          success: true,
          persisted: true,
          emailSent: false,
          message: 'Lead persisted in CRM.',
        });
      }
      return res.status(503).json({
        success: false,
        message: 'Email delivery service is not configured on the server.',
      });
    }

    const resend = new Resend(resendApiKey);
    const contactFrom = process.env.LEADS_FROM_EMAIL?.trim() || 'Yesode <contact@yesode.com>';
    try {
      await Promise.all([
        resend.emails.send({
          from: contactFrom,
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
          from: contactFrom,
          to: lead.email.value,
          subject: 'Mapping your corporate software architecture',
          text: `Hello ${lead.name},\n\nWe have received your strategic consultation request for ${lead.company}.\n\nOne of our founding engineers is reviewing your context and will reach out directly to propose the architecture for your next step.\n\nBest regards,\n\nYesode Engineering Team\nyesode.com`,
        }),
      ]);

      if (persistedLeadId !== null && ingestSecret) {
        await fetch(ingestUrl, {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            'x-lead-ingest-secret': ingestSecret,
          },
          body: JSON.stringify({ leadId: persistedLeadId, emailDeliveryStatus: 'sent' }),
        }).catch(() => {});
      }

      return res.status(200).json({
        success: true,
        persisted: persistedLeadId !== null,
        emailSent: true,
        message: 'Lead routing completed.',
      });
    } catch (emailErr: unknown) {
      if (persistedLeadId !== null && ingestSecret) {
        const errText = emailErr instanceof Error ? emailErr.message : String(emailErr);
        await fetch(ingestUrl, {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            'x-lead-ingest-secret': ingestSecret,
          },
          body: JSON.stringify({
            leadId: persistedLeadId,
            emailDeliveryStatus: 'failed',
            emailDeliveryError: errText.slice(0, 280),
          }),
        }).catch(() => {});
        return res.status(200).json({
          success: true,
          persisted: true,
          emailSent: false,
          message: 'Lead persisted in CRM; email notification queued for retry.',
        });
      }
      throw emailErr;
    }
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
