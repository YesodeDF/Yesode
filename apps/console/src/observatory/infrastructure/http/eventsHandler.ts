import type { VercelRequest, VercelResponse } from '@vercel/node';
import { z } from 'zod';
import { SERVICE_SLUGS } from '../../domain/entities/ObservatoryTypes.ts';
import { getObservatoryRuntime } from '../../application/ObservatoryContainer.ts';
import { HmacRequestVerifier } from '../../infrastructure/security/HmacRequestVerifier.ts';

const serverEventSchema = z.object({
  service: z.enum(SERVICE_SLUGS),
  environment: z.enum(['production', 'preview', 'development']).optional(),
  errorName: z.string().min(1).max(120),
  message: z.string().min(1).max(2000),
  stack: z.string().max(6000).nullable().optional(),
  route: z.string().max(300).nullable().optional(),
  severity: z.enum(['info', 'warning', 'error', 'critical']).optional(),
  release: z.string().max(64).nullable().optional(),
  diagnosticCode: z.string().max(80).optional(),
  meta: z.record(z.string(), z.union([z.string(), z.number(), z.boolean(), z.null()])).optional(),
});

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  const rawBodyStr =
    typeof req.body === 'string'
      ? req.body
      : req.body
      ? JSON.stringify(req.body)
      : '';

  if (Buffer.byteLength(rawBodyStr, 'utf8') > 32768) {
    return res.status(413).json({ error: 'Payload exceeds 32 KB limit.' });
  }

  let parsedJson: unknown;
  try {
    parsedJson = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
  } catch {
    return res.status(400).json({ error: 'Invalid JSON payload.' });
  }

  const parsed = serverEventSchema.safeParse(parsedJson);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid server event payload.' });
  }

  const headerService = String(req.headers['x-observatory-service'] || '');
  if (headerService !== parsed.data.service) {
    return res.status(401).json({ error: 'Unauthorized server event.' });
  }

  try {
    const runtime = getObservatoryRuntime();
    await runtime.ensureSchemaReady();
    const auth = await HmacRequestVerifier.verifyAndConsumeNonce({
      storage: runtime.storage,
      buffer: runtime.buffer,
      serviceSlug: parsed.data.service,
      timestampHeader: String(req.headers['x-observatory-timestamp'] || ''),
      nonceHeader: String(req.headers['x-observatory-nonce'] || ''),
      signatureHeader: String(req.headers['x-observatory-signature'] || ''),
      rawBody: rawBodyStr,
    });

    if (!auth.ok) {
      console.warn('[Observatory Events] HMAC verification failed:', auth.reason);
      return res.status(401).json({ error: 'Invalid HMAC signature.' });
    }

    const result = await runtime.ingestServer.execute(parsed.data);
    await runtime.buffer.incrementMonthlyCounter('neonWakeupsEstimate', 1).catch(() => {});
    return res.status(202).json({ accepted: true, ...result });
  } catch (err: unknown) {
    console.error('[Observatory Events Error]:', err instanceof Error ? err.message : err);
    return res.status(500).json({ error: 'Failed to process server event.' });
  }
}
