import type { VercelRequest, VercelResponse } from '@vercel/node';
import { z } from 'zod';
import { SERVICE_SLUGS } from '../../modules/observatory/domain/entities/ObservatoryTypes.ts';
import { getObservatoryRuntime } from '../../modules/observatory/application/ObservatoryContainer.ts';
import { HmacRequestVerifier } from '../../modules/observatory/infrastructure/security/HmacRequestVerifier.ts';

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
    return res.status(413).json({ error: 'Payload excede o limite de 32 KB.' });
  }

  let parsedJson: unknown;
  try {
    parsedJson = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
  } catch {
    return res.status(400).json({ error: 'JSON inválido.' });
  }

  const parsed = serverEventSchema.safeParse(parsedJson);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Evento de servidor inválido.' });
  }

  const headerService = String(req.headers['x-observatory-service'] || '');
  if (headerService !== parsed.data.service) {
    return res.status(401).json({ error: 'Serviço do header não corresponde ao payload.' });
  }

  try {
    const runtime = getObservatoryRuntime();
    await runtime.ensureSchemaReady();
    const auth = await HmacRequestVerifier.verifyAndConsumeNonce({
      storage: runtime.storage,
      serviceSlug: parsed.data.service,
      timestampHeader: String(req.headers['x-observatory-timestamp'] || ''),
      nonceHeader: String(req.headers['x-observatory-nonce'] || ''),
      signatureHeader: String(req.headers['x-observatory-signature'] || ''),
      rawBody: rawBodyStr,
    });

    if (!auth.ok) {
      return res.status(401).json({ error: 'Assinatura HMAC inválida.', reason: auth.reason });
    }

    const result = await runtime.ingestServer.execute(parsed.data);
    await runtime.buffer.incrementMonthlyCounter('neonWakeupsEstimate', 1).catch(() => {});
    return res.status(202).json({ accepted: true, ...result });
  } catch (err: unknown) {
    console.error('[Observatory Events Error]:', err instanceof Error ? err.message : err);
    return res.status(500).json({ error: 'Falha ao processar evento de servidor.' });
  }
}
