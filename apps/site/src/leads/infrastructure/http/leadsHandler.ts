import crypto from 'crypto';
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { Resend } from 'resend';
import dotenv from 'dotenv';
import { Lead } from '../../domain/Lead.ts';
import { DomainError } from '../../domain/LeadErrors.ts';
import { LeadEmailHtmlRenderer } from '../email/LeadEmailHtmlRenderer.ts';
import {
  applyPublicCors,
  BotTrapValidator,
  InMemoryRateLimiter,
  RateLimitExceededError,
  resolveClientIp,
  SecurityError,
} from '@yesode/shared/http-security';

dotenv.config();

const rateLimiter = InMemoryRateLimiter.getInstance();

export function resolveLeadNotifyRecipients(
  env: Record<string, string | undefined> = process.env
): string[] {
  const raw = (env.LEADS_NOTIFY_TO || env.OBSERVATORY_ALERT_TO || '').trim();
  if (raw) {
    const parsed = raw
      .split(/[,;]+/)
      .map((item) => item.trim())
      .filter((item) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(item));
    if (parsed.length > 0) {
      return Array.from(new Set(parsed));
    }
  }
  return ['filipe@yesode.com', 'davi@yesode.com'];
}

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

    const attrRaw = req.body?.attribution;
    const rawAttribution =
      attrRaw && typeof attrRaw === 'object' && typeof attrRaw.source === 'string'
        ? `${String(attrRaw.source).slice(0, 60)} · ${String(attrRaw.campaign || 'footer').slice(0, 60)}`
        : null;
    const timestamp = new Date().toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' });
    const locale = LeadEmailHtmlRenderer.resolveLocale(
      typeof req.body?.locale === 'string' ? req.body.locale : null,
      typeof req.headers['accept-language'] === 'string'
        ? req.headers['accept-language']
        : null
    );
    const confirmationEmail = LeadEmailHtmlRenderer.buildLeadConfirmation({
      name: lead.name,
      email: lead.email.value,
      company: lead.company,
      locale,
    });
    const internalAlertEmail = LeadEmailHtmlRenderer.buildInternalAlert({
      name: lead.name,
      email: lead.email.value,
      company: lead.company,
      attribution: rawAttribution,
      timestamp,
    });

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
    if (!ingestSecret || !ingestUrl) {
      console.warn(
        '[leads] INTERNAL_LEAD_INGEST_SECRET / OBSERVATORY_CRON_SECRET ausente — lead não enviado ao Console.'
      );
    } else {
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
          utmMedium: attrRaw?.medium ? String(attrRaw.medium).slice(0, 120) : undefined,
          utmCampaign: attrRaw?.campaign ? String(attrRaw.campaign).slice(0, 120) : undefined,
          landingPage: attrRaw?.landingRoute ? String(attrRaw.landingRoute).slice(0, 240) : undefined,
        }),
        signal: AbortSignal.timeout(8000),
      }).catch((err: unknown) => {
        console.error(
          '[leads] Falha de rede ao enviar lead ao Console:',
          err instanceof Error ? err.message : err
        );
        return null;
      });

      if (ingestRes && ingestRes.ok) {
        const ingestJson = (await ingestRes.json().catch(() => ({}))) as { leadId?: number };
        if (typeof ingestJson.leadId === 'number') {
          persistedLeadId = ingestJson.leadId;
        }
      } else if (ingestRes) {
        const errBody = await ingestRes.text().catch(() => '');
        console.error(
          `[leads] Console /api/crm/ingest-lead retornou HTTP ${ingestRes.status}:`,
          errBody.slice(0, 200)
        );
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
    const notifyTo = resolveLeadNotifyRecipients(process.env);
    try {
      const [alertOutcome, confirmOutcome] = await Promise.allSettled([
        resend.emails.send({
          from: contactFrom,
          to: notifyTo,
          replyTo: lead.email.value,
          subject: internalAlertEmail.subject,
          html: internalAlertEmail.html,
          text: internalAlertEmail.text,
        }),
        resend.emails.send({
          from: contactFrom,
          to: lead.email.value,
          replyTo: 'contact@yesode.com',
          subject: confirmationEmail.subject,
          html: confirmationEmail.html,
          text: confirmationEmail.text,
        }),
      ]);

      const errors: string[] = [];
      if (alertOutcome.status === 'rejected') {
        errors.push(`alert: ${alertOutcome.reason instanceof Error ? alertOutcome.reason.message : String(alertOutcome.reason)}`);
      } else if (alertOutcome.value?.error) {
        errors.push(`alert: ${alertOutcome.value.error.message}`);
      }
      if (confirmOutcome.status === 'rejected') {
        errors.push(`confirm: ${confirmOutcome.reason instanceof Error ? confirmOutcome.reason.message : String(confirmOutcome.reason)}`);
      } else if (confirmOutcome.value?.error) {
        errors.push(`confirm: ${confirmOutcome.value.error.message}`);
      }

      if (errors.length > 0) {
        console.error('[leads] Erro no envio via Resend:', errors.join(' | '));
      }

      const confirmSucceeded =
        confirmOutcome.status === 'fulfilled' && !confirmOutcome.value?.error;

      if (persistedLeadId !== null && ingestSecret) {
        await fetch(ingestUrl, {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            'x-lead-ingest-secret': ingestSecret,
          },
          body: JSON.stringify({
            leadId: persistedLeadId,
            emailDeliveryStatus: errors.length === 0 ? 'sent' : 'failed',
            emailDeliveryError: errors.length > 0 ? errors.join(' | ').slice(0, 280) : null,
          }),
          signal: AbortSignal.timeout(5000),
        }).catch(() => {});
      }

      if (!confirmSucceeded && persistedLeadId === null) {
        throw new Error(errors.join(' | ') || 'Email delivery failed.');
      }

      return res.status(200).json({
        success: true,
        persisted: persistedLeadId !== null,
        emailSent: errors.length === 0,
        message: errors.length === 0 ? 'Lead routing completed.' : 'Lead routed with partial email warning.',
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
