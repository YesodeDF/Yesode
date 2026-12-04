import type { PortalSqlRunner } from '../db/PortalDb.ts';
import { PortalAuditService } from '../db/PortalDb.ts';
import type { PortalRole } from '../security/PortalAuthGuard.ts';
import { canPortalUserWrite } from '../security/PortalAuthGuard.ts';

export type PortalRequestCategory =
  | 'support'
  | 'deliverable_question'
  | 'scope_change'
  | 'access'
  | 'billing'
  | 'other';

export interface PortalRequestDto {
  id: number;
  projectId: number | null;
  category: PortalRequestCategory;
  title: string;
  description: string;
  externalStatus: string;
  createdByEmail: string;
  createdAt: string;
  updatedAt: string;
}

export interface PortalRequestMessageDto {
  id: number;
  authorType: 'client' | 'team';
  authorEmail: string;
  body: string;
  createdAt: string;
}

export class PortalRequestsRepository {
  constructor(private readonly sql: PortalSqlRunner) {}

  public async listClientRequests(companyId: number): Promise<PortalRequestDto[]> {
    const rows = await this.sql.query(
      `SELECT id, project_id, category, title, description, external_status, created_by_email, created_at, updated_at
       FROM client_portal.requests
       WHERE company_id = $1
       ORDER BY updated_at DESC, id DESC
       LIMIT 100`,
      [companyId]
    );
    return rows.map((r) => ({
      id: Number(r.id),
      projectId: r.project_id != null ? Number(r.project_id) : null,
      category: String(r.category) as PortalRequestCategory,
      title: String(r.title),
      description: String(r.description),
      externalStatus: String(r.external_status),
      createdByEmail: String(r.created_by_email),
      createdAt: String(r.created_at),
      updatedAt: String(r.updated_at),
    }));
  }

  public async getClientRequestDetail(
    companyId: number,
    requestId: number
  ): Promise<{ request: PortalRequestDto; messages: PortalRequestMessageDto[] } | null> {
    const reqRows = await this.sql.query(
      `SELECT id, project_id, category, title, description, external_status, created_by_email, created_at, updated_at
       FROM client_portal.requests
       WHERE id = $1 AND company_id = $2
       LIMIT 1`,
      [requestId, companyId]
    );
    if (!reqRows[0]) return null;

    // Strictly filter visibility = 'external' so internal team notes never leak
    const msgRows = await this.sql.query(
      `SELECT id, author_type, author_email, body, created_at
       FROM client_portal.request_messages
       WHERE request_id = $1 AND company_id = $2 AND visibility = 'external'
       ORDER BY created_at ASC, id ASC`,
      [requestId, companyId]
    );

    const r = reqRows[0];
    return {
      request: {
        id: Number(r.id),
        projectId: r.project_id != null ? Number(r.project_id) : null,
        category: String(r.category) as PortalRequestCategory,
        title: String(r.title),
        description: String(r.description),
        externalStatus: String(r.external_status),
        createdByEmail: String(r.created_by_email),
        createdAt: String(r.created_at),
        updatedAt: String(r.updated_at),
      },
      messages: msgRows.map((m) => ({
        id: Number(m.id),
        authorType: String(m.author_type) as 'client' | 'team',
        authorEmail: String(m.author_email),
        body: String(m.body),
        createdAt: String(m.created_at),
      })),
    };
  }

  public async createClientRequest(
    companyId: number,
    userId: number,
    userEmail: string,
    role: PortalRole,
    input: {
      projectId?: number | null;
      category: PortalRequestCategory;
      title: string;
      description: string;
      idempotencyKey?: string;
    }
  ): Promise<PortalRequestDto> {
    if (!canPortalUserWrite(role)) {
      throw new Error('FORBIDDEN: viewer role cannot create requests.');
    }

    if (input.idempotencyKey) {
      const existing = await this.sql.query(
        `SELECT id, project_id, category, title, description, external_status, created_by_email, created_at, updated_at
         FROM client_portal.requests
         WHERE idempotency_key = $1 AND company_id = $2
         LIMIT 1`,
        [input.idempotencyKey, companyId]
      );
      if (existing[0]) {
        const r = existing[0];
        return {
          id: Number(r.id),
          projectId: r.project_id != null ? Number(r.project_id) : null,
          category: String(r.category) as PortalRequestCategory,
          title: String(r.title),
          description: String(r.description),
          externalStatus: String(r.external_status),
          createdByEmail: String(r.created_by_email),
          createdAt: String(r.created_at),
          updatedAt: String(r.updated_at),
        };
      }
    }

    let verifiedProjectId: number | null = null;
    if (input.projectId != null) {
      const projRows = await this.sql.query(
        `SELECT 1 FROM client_portal.project_access
         WHERE company_id = $1 AND project_id = $2 AND is_enabled = TRUE
         LIMIT 1`,
        [companyId, input.projectId]
      );
      if (!projRows[0]) {
        throw new Error('Project not found or not accessible for this organization.');
      }
      verifiedProjectId = input.projectId;
    }

    const rows = await this.sql.query(
      `INSERT INTO client_portal.requests (
         company_id, project_id, created_by_user_id, created_by_email,
         category, title, description, external_status, idempotency_key
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, 'received', $8)
       RETURNING id, project_id, category, title, description, external_status, created_by_email, created_at, updated_at`,
      [
        companyId,
        verifiedProjectId,
        userId,
        userEmail,
        input.category,
        input.title.trim(),
        input.description.trim(),
        input.idempotencyKey || null,
      ]
    );

    const r = rows[0];
    await PortalAuditService.record(this.sql, {
      companyId,
      actorType: 'portal_user',
      actorId: userId,
      actorEmail: userEmail,
      entityType: 'request',
      entityId: Number(r.id),
      action: 'create',
      summary: { category: input.category, projectId: verifiedProjectId },
    });

    return {
      id: Number(r.id),
      projectId: r.project_id != null ? Number(r.project_id) : null,
      category: String(r.category) as PortalRequestCategory,
      title: String(r.title),
      description: String(r.description),
      externalStatus: String(r.external_status),
      createdByEmail: String(r.created_by_email),
      createdAt: String(r.created_at),
      updatedAt: String(r.updated_at),
    };
  }

  public async addClientMessage(
    companyId: number,
    _userId: number,
    userEmail: string,
    role: PortalRole,
    input: { requestId: number; body: string; idempotencyKey?: string }
  ): Promise<{ messageId: number }> {
    if (!canPortalUserWrite(role)) {
      throw new Error('FORBIDDEN: viewer role cannot reply to requests.');
    }

    const reqRows = await this.sql.query(
      `SELECT id, external_status FROM client_portal.requests WHERE id = $1 AND company_id = $2 LIMIT 1`,
      [input.requestId, companyId]
    );
    if (!reqRows[0]) throw new Error('Request not found.');

    if (input.idempotencyKey) {
      const existing = await this.sql.query(
        `SELECT id FROM client_portal.request_messages WHERE idempotency_key = $1 AND company_id = $2 LIMIT 1`,
        [input.idempotencyKey, companyId]
      );
      if (existing[0]) return { messageId: Number(existing[0].id) };
    }

    const msgRows = await this.sql.query(
      `INSERT INTO client_portal.request_messages (
         request_id, company_id, author_type, author_email, visibility, body, idempotency_key
       ) VALUES ($1, $2, 'client', $3, 'external', $4, $5)
       RETURNING id`,
      [input.requestId, companyId, userEmail, input.body.trim(), input.idempotencyKey || null]
    );

    const curStatus = String(reqRows[0].external_status);
    if (curStatus === 'resolved' || curStatus === 'closed' || curStatus === 'waiting_for_client') {
      await this.sql.query(
        `UPDATE client_portal.requests SET external_status = 'under_review', updated_at = NOW() WHERE id = $1`,
        [input.requestId]
      );
    } else {
      await this.sql.query(
        `UPDATE client_portal.requests SET updated_at = NOW() WHERE id = $1`,
        [input.requestId]
      );
    }

    return { messageId: Number(msgRows[0].id) };
  }

  // --- Console Operations ---

  public async listConsoleQueue(): Promise<
    Array<{
      id: number;
      companyId: number;
      companyName: string;
      projectId: number | null;
      category: string;
      title: string;
      externalStatus: string;
      internalPriority: string;
      linkedTaskId: number | null;
      createdByEmail: string;
      updatedAt: string;
    }>
  > {
    const rows = await this.sql.query(
      `SELECT r.id, r.company_id, c.name AS company_name, c.legal_name, r.project_id,
              r.category, r.title, r.external_status, r.internal_priority,
              r.linked_task_id, r.created_by_email, r.updated_at
       FROM client_portal.requests r
       INNER JOIN internal_os.companies c ON c.id = r.company_id
       ORDER BY r.updated_at DESC, r.id DESC
       LIMIT 100`
    );
    return rows.map((r) => ({
      id: Number(r.id),
      companyId: Number(r.company_id),
      companyName: String(r.company_name || r.legal_name),
      projectId: r.project_id != null ? Number(r.project_id) : null,
      category: String(r.category),
      title: String(r.title),
      externalStatus: String(r.external_status),
      internalPriority: String(r.internal_priority),
      linkedTaskId: r.linked_task_id != null ? Number(r.linked_task_id) : null,
      createdByEmail: String(r.created_by_email),
      updatedAt: String(r.updated_at),
    }));
  }

  public async addTeamReply(
    requestId: number,
    input: {
      body: string;
      visibility: 'external' | 'internal';
      externalStatus?: string;
      internalPriority?: string;
    },
    actor: { id: number; email: string }
  ): Promise<{ messageId: number; companyId: number }> {
    const reqRows = await this.sql.query(
      `SELECT id, company_id FROM client_portal.requests WHERE id = $1 LIMIT 1`,
      [requestId]
    );
    if (!reqRows[0]) throw new Error('Request not found.');
    const companyId = Number(reqRows[0].company_id);

    const msgRows = await this.sql.query(
      `INSERT INTO client_portal.request_messages (
         request_id, company_id, author_type, author_email, visibility, body
       ) VALUES ($1, $2, 'team', $3, $4, $5)
       RETURNING id`,
      [requestId, companyId, actor.email, input.visibility, input.body.trim()]
    );

    if (input.externalStatus || input.internalPriority) {
      await this.sql.query(
        `UPDATE client_portal.requests
         SET external_status = COALESCE($2, external_status),
             internal_priority = COALESCE($3, internal_priority),
             updated_at = NOW()
         WHERE id = $1`,
        [requestId, input.externalStatus || null, input.internalPriority || null]
      );
    }

    return { messageId: Number(msgRows[0].id), companyId };
  }

  public async convertRequestToTask(
    requestId: number,
    actor: { id: number; email: string }
  ): Promise<{ taskId: number }> {
    const reqRows = await this.sql.query(
      `SELECT id, company_id, project_id, title, description, internal_priority, linked_task_id
       FROM client_portal.requests WHERE id = $1 LIMIT 1`,
      [requestId]
    );
    if (!reqRows[0]) throw new Error('Request not found.');
    const req = reqRows[0];

    if (req.linked_task_id != null) {
      return { taskId: Number(req.linked_task_id) };
    }

    const tRows = await this.sql.query(
      `INSERT INTO internal_os.tasks (
         project_id, title, description, priority, status, created_by
       ) VALUES ($1, $2, $3, $4, 'todo', $5)
       RETURNING id`,
      [
        req.project_id ?? null,
        `[Portal #${requestId}] ${String(req.title)}`,
        String(req.description),
        String(req.internal_priority || 'medium'),
        actor.id,
      ]
    );
    const taskId = Number(tRows[0].id);

    await this.sql.query(
      `UPDATE client_portal.requests
       SET linked_task_id = $2, external_status = 'in_progress', updated_at = NOW()
       WHERE id = $1`,
      [requestId, taskId]
    );

    await PortalAuditService.record(this.sql, {
      companyId: Number(req.company_id),
      actorType: 'console_user',
      actorId: actor.id,
      actorEmail: actor.email,
      entityType: 'request',
      entityId: requestId,
      action: 'convert_to_task',
      summary: { taskId },
    });

    return { taskId };
  }
}
