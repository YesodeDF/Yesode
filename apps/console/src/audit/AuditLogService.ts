import type { InternalSqlRunner } from '../internal-os/InternalOsDb.ts';

export interface AuditEntryInput {
  actorUserId?: number | null;
  actorEmail?: string | null;
  entityType: string;
  entityId: string | number;
  action: string;
  summary?: Record<string, unknown>;
}

export interface AuditLogRow {
  id: number;
  actorUserId: number | null;
  actorEmail: string | null;
  entityType: string;
  entityId: string;
  action: string;
  summary: Record<string, unknown>;
  createdAt: string;
}

export class AuditLogService {
  public static async record(sql: InternalSqlRunner, input: AuditEntryInput): Promise<void> {
    await sql.query(
      `INSERT INTO internal_os.audit_logs (
         actor_user_id, actor_email, entity_type, entity_id, action, summary
       ) VALUES ($1, $2, $3, $4, $5, $6::jsonb)`,
      [
        input.actorUserId ?? null,
        input.actorEmail ?? null,
        input.entityType,
        String(input.entityId),
        input.action,
        JSON.stringify(input.summary || {}),
      ]
    );
  }

  public static async listRecent(sql: InternalSqlRunner, limit = 50): Promise<AuditLogRow[]> {
    const safeLimit = Math.min(200, Math.max(1, limit));
    const rows = await sql.query(
      `SELECT id, actor_user_id, actor_email, entity_type, entity_id, action, summary, created_at
       FROM internal_os.audit_logs
       ORDER BY created_at DESC, id DESC
       LIMIT $1`,
      [safeLimit]
    );
    return rows.map((r) => ({
      id: Number(r.id),
      actorUserId: r.actor_user_id != null ? Number(r.actor_user_id) : null,
      actorEmail: r.actor_email ? String(r.actor_email) : null,
      entityType: String(r.entity_type),
      entityId: String(r.entity_id),
      action: String(r.action),
      summary: (r.summary as Record<string, unknown>) || {},
      createdAt: new Date(String(r.created_at)).toISOString(),
    }));
  }
}
