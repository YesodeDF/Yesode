import type { VercelRequest, VercelResponse } from '@vercel/node';

export function parseJsonBody(req: VercelRequest): Record<string, unknown> {
  if (!req.body) return {};
  if (typeof req.body === 'string') {
    try {
      return JSON.parse(req.body) as Record<string, unknown>;
    } catch {
      return {};
    }
  }
  return req.body as Record<string, unknown>;
}

export function classifyDatabaseError(err: unknown): { code: string; message: string } | null {
  const msg = err instanceof Error ? err.message : String(err);
  const lower = msg.toLowerCase();
  if (lower.includes('neon database connection not found')) {
    return { code: 'NO_DATABASE_URL', message: 'Database connection is not configured.' };
  }
  if (lower.includes('password authentication failed') || lower.includes('28p01')) {
    return { code: 'DB_AUTH_FAILED', message: 'Database rejected the configured credentials.' };
  }
  if (
    lower.includes('enotfound') ||
    lower.includes('etimedout') ||
    lower.includes('econnrefused') ||
    lower.includes('fetch failed')
  ) {
    return { code: 'DB_UNREACHABLE', message: 'Database host is unreachable or timed out.' };
  }
  return null;
}

export function handleObservatoryHttpError(res: VercelResponse, err: unknown): VercelResponse {
  const rawMsg = err instanceof Error ? err.message : String(err);
  console.error('[Observatory Ops Error]:', rawMsg);
  const dbClassified = classifyDatabaseError(err);
  if (dbClassified) {
    return res.status(503).json({
      ok: false,
      code: dbClassified.code,
      error: dbClassified.message,
    });
  }
  return res.status(500).json({ ok: false, error: 'Internal Observatory error.' });
}
