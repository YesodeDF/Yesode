import { normalizePagination, type InternalSqlRunner, type PaginatedResult } from '../internal-os/InternalOsDb.ts';
import { AuditLogService } from '../audit/AuditLogService.ts';

export interface MeetingRecord {
  id: number;
  title: string;
  scheduledAt: string;
  timezone: string;
  locationOrLink: string | null;
  participants: string[];
  agenda: string;
  notes: string;
  decisions: string;
  companyId: number | null;
  contactId: number | null;
  opportunityId: number | null;
  projectId: number | null;
  status: string;
  createdAt: string;
}

export class MeetingsRepository {
  private readonly sql: InternalSqlRunner;
  constructor(sql: InternalSqlRunner) {
    this.sql = sql;
  }

  public async listMeetings(params: {
    companyId?: number;
    opportunityId?: number;
    projectId?: number;
    page?: unknown;
    pageSize?: unknown;
  }): Promise<PaginatedResult<MeetingRecord>> {
    const { page, pageSize, offset } = normalizePagination(params.page, params.pageSize);
    const where: string[] = [];
    const values: unknown[] = [];

    if (params.companyId) {
      values.push(params.companyId);
      where.push(`company_id = $${values.length}`);
    }
    if (params.opportunityId) {
      values.push(params.opportunityId);
      where.push(`opportunity_id = $${values.length}`);
    }
    if (params.projectId) {
      values.push(params.projectId);
      where.push(`project_id = $${values.length}`);
    }

    const whereSql = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';
    const countRows = await this.sql.query(
      `SELECT COUNT(*)::int AS total FROM internal_os.meetings ${whereSql}`,
      values
    );
    const total = Number(countRows[0]?.total || 0);
    const listValues = [...values, pageSize, offset];

    const rows = await this.sql.query(
      `SELECT * FROM internal_os.meetings ${whereSql} ORDER BY scheduled_at DESC LIMIT $${listValues.length - 1} OFFSET $${listValues.length}`,
      listValues
    );

    return {
      total,
      page,
      pageSize,
      items: rows.map((r) => ({
        id: Number(r.id),
        title: String(r.title),
        scheduledAt: new Date(String(r.scheduled_at)).toISOString(),
        timezone: String(r.timezone || 'America/Sao_Paulo'),
        locationOrLink: r.location_or_link ? String(r.location_or_link) : null,
        participants: Array.isArray(r.participants) ? r.participants.map(String) : [],
        agenda: String(r.agenda || ''),
        notes: String(r.notes || ''),
        decisions: String(r.decisions || ''),
        companyId: r.company_id != null ? Number(r.company_id) : null,
        contactId: r.contact_id != null ? Number(r.contact_id) : null,
        opportunityId: r.opportunity_id != null ? Number(r.opportunity_id) : null,
        projectId: r.project_id != null ? Number(r.project_id) : null,
        status: String(r.status || 'scheduled'),
        createdAt: new Date(String(r.created_at)).toISOString(),
      })),
    };
  }

  public async createMeeting(
    input: {
      title: string;
      scheduledAt: string;
      timezone?: string;
      locationOrLink?: string;
      participants?: string[];
      agenda?: string;
      companyId?: number | null;
      contactId?: number | null;
      opportunityId?: number | null;
      projectId?: number | null;
    },
    actor: { id: number; email: string }
  ): Promise<MeetingRecord> {
    const rows = await this.sql.query(
      `INSERT INTO internal_os.meetings (
         title, scheduled_at, timezone, location_or_link, participants, agenda,
         company_id, contact_id, opportunity_id, project_id, created_by
       ) VALUES ($1, $2::timestamptz, $3, $4, $5::text[], $6, $7, $8, $9, $10, $11)
       RETURNING *`,
      [
        input.title.trim(),
        input.scheduledAt,
        input.timezone || 'America/Sao_Paulo',
        input.locationOrLink?.trim() || null,
        input.participants || [],
        input.agenda || '',
        input.companyId ?? null,
        input.contactId ?? null,
        input.opportunityId ?? null,
        input.projectId ?? null,
        actor.id,
      ]
    );
    const r = rows[0];
    await AuditLogService.record(this.sql, {
      actorUserId: actor.id,
      actorEmail: actor.email,
      entityType: 'meeting',
      entityId: Number(r.id),
      action: 'create',
      summary: { title: String(r.title), scheduledAt: String(r.scheduled_at) },
    });
    return {
      id: Number(r.id),
      title: String(r.title),
      scheduledAt: new Date(String(r.scheduled_at)).toISOString(),
      timezone: String(r.timezone),
      locationOrLink: r.location_or_link ? String(r.location_or_link) : null,
      participants: Array.isArray(r.participants) ? r.participants.map(String) : [],
      agenda: String(r.agenda || ''),
      notes: String(r.notes || ''),
      decisions: String(r.decisions || ''),
      companyId: r.company_id != null ? Number(r.company_id) : null,
      contactId: r.contact_id != null ? Number(r.contact_id) : null,
      opportunityId: r.opportunity_id != null ? Number(r.opportunity_id) : null,
      projectId: r.project_id != null ? Number(r.project_id) : null,
      status: String(r.status),
      createdAt: new Date(String(r.created_at)).toISOString(),
    };
  }

  public async updateMeetingOutcome(
    meetingId: number,
    input: { notes?: string; decisions?: string; status?: 'scheduled' | 'completed' | 'cancelled' },
    actor: { id: number; email: string }
  ): Promise<void> {
    await this.sql.query(
      `UPDATE internal_os.meetings
       SET notes = COALESCE($2, notes),
           decisions = COALESCE($3, decisions),
           status = COALESCE($4, status),
           updated_at = NOW()
       WHERE id = $1`,
      [meetingId, input.notes ?? null, input.decisions ?? null, input.status || null]
    );
    await AuditLogService.record(this.sql, {
      actorUserId: actor.id,
      actorEmail: actor.email,
      entityType: 'meeting',
      entityId: meetingId,
      action: 'update_outcome',
      summary: { status: input.status || null },
    });
  }

  public async convertFollowupToTask(
    meetingId: number,
    input: { title: string; assigneeUserId?: number | null; dueDate?: string | null },
    actor: { id: number; email: string }
  ): Promise<{ followupId: number; taskId: number }> {
    const meetingRows = await this.sql.query(
      `SELECT project_id FROM internal_os.meetings WHERE id = $1 LIMIT 1`,
      [meetingId]
    );
    if (!meetingRows[0]) {
      throw new Error('Meeting not found.');
    }
    const projectId = meetingRows[0].project_id != null ? Number(meetingRows[0].project_id) : null;

    const taskRows = await this.sql.query(
      `INSERT INTO internal_os.tasks (project_id, title, assignee_user_id, due_date, created_by)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id`,
      [projectId, input.title.trim(), input.assigneeUserId ?? actor.id, input.dueDate || null, actor.id]
    );
    const taskId = Number(taskRows[0].id);

    const fRows = await this.sql.query(
      `INSERT INTO internal_os.meeting_followups (meeting_id, title, assignee_user_id, due_date, converted_task_id)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id`,
      [meetingId, input.title.trim(), input.assigneeUserId ?? actor.id, input.dueDate || null, taskId]
    );

    return { followupId: Number(fRows[0].id), taskId };
  }
}
