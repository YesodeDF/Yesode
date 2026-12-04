import crypto from 'crypto';
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { z } from 'zod';
import { createNeonSqlRunner } from '../internal-os/InternalOsDb.ts';
import { ensureInternalOsSchema } from '../internal-os/InternalOsSchemaBootstrap.ts';
import { CrmRepository } from './CrmRepository.ts';

const ingestLeadSchema = z.object({
  idempotencyKey: z.string().min(8).max(160),
  name: z.string().min(2).max(140),
  email: z.string().email().max(180),
  phone: z.string().max(60).optional(),
  companyName: z.string().max(160).optional(),
  message: z.string().max(4000).optional(),
  source: z.string().max(80).optional(),
  utmSource: z.string().max(120).optional(),
  utmMedium: z.string().max(120).optional(),
  utmCampaign: z.string().max(120).optional(),
  landingPage: z.string().max(240).optional(),
});

const markEmailSchema = z.object({
  leadId: z.number().int().positive(),
  emailDeliveryStatus: z.enum(['sent', 'failed']),
  emailDeliveryError: z.string().max(300).optional().nullable(),
});

function verifyLeadIngestSignature(req: VercelRequest): boolean {
  const secret = (
    process.env.INTERNAL_LEAD_INGEST_SECRET ||
    process.env.OBSERVATORY_CRON_SECRET ||
    ''
  ).trim();
  if (!secret) return false;
  const provided = String(req.headers['x-lead-ingest-secret'] || '').trim();
  if (!provided) return false;
  const h1 = crypto.createHash('sha256').update(provided).digest();
  const h2 = crypto.createHash('sha256').update(secret).digest();
  return crypto.timingSafeEqual(h1, h2);
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');

  if (!verifyLeadIngestSignature(req)) {
    return res.status(401).json({ ok: false, error: 'Unauthorized lead ingest request.' });
  }

  const sql = createNeonSqlRunner();
  await ensureInternalOsSchema(sql);
  const crm = new CrmRepository(sql);

  if (req.method === 'POST') {
    const parsed = ingestLeadSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ ok: false, error: 'Invalid lead payload.' });
    }
    const result = await crm.ingestLeadIdempotent(parsed.data);
    return res.status(result.deduplicated ? 200 : 201).json({
      ok: true,
      leadId: result.lead.id,
      deduplicated: result.deduplicated,
    });
  }

  if (req.method === 'PATCH') {
    const parsed = markEmailSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ ok: false, error: 'Invalid delivery status payload.' });
    }
    await crm.markLeadEmailDelivery(
      parsed.data.leadId,
      parsed.data.emailDeliveryStatus,
      parsed.data.emailDeliveryError
    );
    return res.status(200).json({ ok: true });
  }

  return res.status(405).json({ ok: false, error: 'Method Not Allowed' });
}
