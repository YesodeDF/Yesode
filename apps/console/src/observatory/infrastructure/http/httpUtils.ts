import crypto from 'node:crypto';
import type { VercelRequest, VercelResponse } from '@vercel/node';

export class HttpDomainError extends Error {
  readonly status: number;
  readonly code: string;
  readonly hint?: string;

  constructor(status: number, code: string, message: string, hint?: string) {
    super(message);
    this.name = 'HttpDomainError';
    this.status = status;
    this.code = code;
    this.hint = hint;
  }
}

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
  if (err instanceof HttpDomainError) {
    return res.status(err.status).json({
      ok: false,
      code: err.code,
      error: err.message,
      ...(err.hint ? { hint: err.hint } : {}),
    });
  }
  const rawMsg = err instanceof Error ? err.message : String(err);
  const errorId = crypto.randomUUID().slice(0, 8);
  console.error(`[Observatory Ops Error][${errorId}]:`, rawMsg);
  const dbClassified = classifyDatabaseError(err);
  if (dbClassified) {
    return res.status(503).json({
      ok: false,
      code: dbClassified.code,
      errorId,
      error: dbClassified.message,
    });
  }
  return res.status(500).json({
    ok: false,
    code: 'INTERNAL_ERROR',
    errorId,
    error: `Erro interno no servidor (código ${errorId}).`,
    hint: 'Consulte os logs do servidor com este código para diagnóstico.',
  });
}
