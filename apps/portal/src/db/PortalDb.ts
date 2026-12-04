import { neon } from '@neondatabase/serverless';

export type PortalSqlRow = Record<string, unknown>;

export interface PortalSqlRunner {
  query: (sql: string, params?: unknown[]) => Promise<PortalSqlRow[]>;
}

export function resolvePortalDatabaseUrl(): string {
  const candidates = [
    process.env.PORTAL_DATABASE_URL,
    process.env.DATABASE_URL,
    process.env.POSTGRES_URL,
    process.env.NEON_DATABASE_URL,
  ];
  for (const candidate of candidates) {
    if (typeof candidate === 'string' && candidate.trim().length > 0) {
      return candidate.trim();
    }
  }
  return '';
}

export function createPortalNeonSqlRunner(): PortalSqlRunner {
  const url = resolvePortalDatabaseUrl();
  if (!url) {
    throw new Error('Portal database connection string not configured.');
  }
  const client = neon(url);
  return {
    async query(sqlText: string, params: unknown[] = []): Promise<PortalSqlRow[]> {
      const result = await client.query(sqlText, params);
      return Array.isArray(result) ? (result as PortalSqlRow[]) : [];
    },
  };
}

export class PortalAuditService {
  public static async record(
    sql: PortalSqlRunner,
    entry: {
      companyId?: number | null;
      actorType: 'portal_user' | 'console_user' | 'system';
      actorId?: number | null;
      actorEmail?: string | null;
      entityType: string;
      entityId?: string | number | null;
      action: string;
      summary?: Record<string, unknown>;
    }
  ): Promise<void> {
    await sql.query(
      `INSERT INTO client_portal.audit_logs (
         company_id, actor_type, actor_id, actor_email, entity_type, entity_id, action, summary
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb)`,
      [
        entry.companyId ?? null,
        entry.actorType,
        entry.actorId ?? null,
        entry.actorEmail ?? null,
        entry.entityType,
        entry.entityId != null ? String(entry.entityId) : null,
        entry.action,
        JSON.stringify(entry.summary || {}),
      ]
    );
  }
}
