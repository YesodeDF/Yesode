import {
  normalizePagination,
  resolveUnitOfWork,
  type InternalSqlRunner,
  type PaginatedResult,
} from '../internal-os/InternalOsDb.ts';
import { AuditLogService } from '../audit/AuditLogService.ts';
import { PortalBridgeService } from '../internal-os/PortalBridgeService.ts';
import { HttpDomainError } from '../observatory/infrastructure/http/httpUtils.ts';
import { ConvertWonOpportunityToClientUseCase } from '../crm/application/CrmUseCases.ts';
import { PostgresCrmPersistenceAdapter } from '../crm/infrastructure/PostgresCrmPersistenceAdapter.ts';

export interface ClientSummary {
  id: number;
  name: string;
  legalName: string | null;
  domain: string | null;
  segment: string | null;
  clientSince: string | null;
  activeProjectsCount: number;
  totalContracted: string;
}

export interface ContractRecord {
  id: number;
  companyId: number;
  opportunityId: number | null;
  title: string;
  scopeSummary: string;
  contractValue: string;
  currency: string;
  status: string;
  startDate: string | null;
  endDate: string | null;
  createdAt: string;
}

export class ClientsRepository {
  private readonly sql: InternalSqlRunner;
  constructor(sql: InternalSqlRunner) {
    this.sql = sql;
  }

  public async listClients(params: {
    search?: string;
    page?: unknown;
    pageSize?: unknown;
  }): Promise<PaginatedResult<ClientSummary>> {
    const { page, pageSize, offset } = normalizePagination(params.page, params.pageSize);
    const where = [`co.lifecycle_stage = 'client'`];
    const values: unknown[] = [];

    if (params.search?.trim()) {
      values.push(`%${params.search.trim().toLowerCase()}%`);
      where.push(`(LOWER(co.name) LIKE $${values.length} OR LOWER(COALESCE(co.domain, '')) LIKE $${values.length})`);
    }
    const whereSql = `WHERE ${where.join(' AND ')}`;
    const countRows = await this.sql.query(
      `SELECT COUNT(*)::int AS total FROM internal_os.companies co ${whereSql}`,
      values
    );
    const total = Number(countRows[0]?.total || 0);
    const listValues = [...values, pageSize, offset];

    const rows = await this.sql.query(
      `SELECT co.id, co.name, co.legal_name, co.domain, co.segment, co.client_since,
              (SELECT COUNT(*)::int FROM internal_os.projects p WHERE p.company_id = co.id AND p.status IN ('planned', 'active', 'at_risk')) AS active_projects_count,
              COALESCE((SELECT SUM(c.contract_value) FROM internal_os.contracts c WHERE c.company_id = co.id AND c.status != 'cancelled'), 0.00) AS total_contracted
       FROM internal_os.companies co
       ${whereSql}
       ORDER BY co.client_since DESC NULLS LAST, co.id DESC
       LIMIT $${listValues.length - 1} OFFSET $${listValues.length}`,
      listValues
    );

    return {
      total,
      page,
      pageSize,
      items: rows.map((r) => ({
        id: Number(r.id),
        name: String(r.name),
        legalName: r.legal_name ? String(r.legal_name) : null,
        domain: r.domain ? String(r.domain) : null,
        segment: r.segment ? String(r.segment) : null,
        clientSince: r.client_since ? new Date(String(r.client_since)).toISOString() : null,
        activeProjectsCount: Number(r.active_projects_count || 0),
        totalContracted: Number(r.total_contracted || 0).toFixed(2),
      })),
    };
  }

  public async convertWonOpportunityToClient(
    input: {
      opportunityId: number;
      contractTitle?: string;
      scopeSummary?: string;
      createProject?: boolean;
      projectName?: string;
    },
    actor: { id: number; email: string },
  ): Promise<{
    companyId: number;
    contractId: number;
    projectId: number | null;
    alreadyConverted: boolean;
  }> {
    const adapter = new PostgresCrmPersistenceAdapter();
    const useCase = new ConvertWonOpportunityToClientUseCase(
      resolveUnitOfWork(this.sql),
      adapter,
      adapter,
    );
    return useCase.execute(input, actor);
  }

  public async getClientDetail(companyId: number): Promise<Record<string, unknown> | null> {
    if (!Number.isInteger(companyId) || companyId <= 0) return null;
    const companies = await this.sql.query(
      `SELECT * FROM internal_os.companies WHERE id = $1 LIMIT 1`,
      [companyId]
    );
    if (!companies[0]) return null;

    const portalBridge = new PortalBridgeService(this.sql);
    await portalBridge.ensurePortalTables();

    const [
      contacts,
      opportunities,
      contracts,
      projects,
      meetings,
      receivables,
      notes,
      reports,
      decisions,
      portalAccess,
      portalProjectAccess,
      portalRequests,
      portalFeedbacks,
    ] = await Promise.all([
      this.sql.query(`SELECT * FROM internal_os.contacts WHERE company_id = $1 ORDER BY id DESC`, [companyId]),
      this.sql.query(`SELECT * FROM internal_os.opportunities WHERE company_id = $1 ORDER BY updated_at DESC`, [companyId]),
      this.sql.query(`SELECT * FROM internal_os.contracts WHERE company_id = $1 ORDER BY id DESC`, [companyId]),
      this.sql.query(`SELECT * FROM internal_os.projects WHERE company_id = $1 ORDER BY id DESC`, [companyId]),
      this.sql.query(
        `SELECT id, project_id, title, scheduled_at AS starts_at, status, location_or_link AS meeting_link, is_client_visible, client_summary
         FROM internal_os.meetings WHERE company_id = $1 ORDER BY scheduled_at DESC LIMIT 50`,
        [companyId]
      ),
      this.sql.query(
        `SELECT id, project_id, description, expected_amount, received_amount, currency, due_date, status, is_client_visible
         FROM internal_os.receivables WHERE company_id = $1 ORDER BY due_date ASC, id DESC LIMIT 100`,
        [companyId]
      ),
      this.sql.query(
        `SELECT id, kind, title, body, actor_email, created_at
         FROM internal_os.activities
         WHERE entity_type = 'company' AND entity_id = $1
         ORDER BY created_at DESC, id DESC LIMIT 100`,
        [companyId]
      ),
      this.sql.query(
        `SELECT r.*, p.name AS project_name
         FROM internal_os.client_reports r
         LEFT JOIN internal_os.projects p ON p.id = r.project_id
         WHERE r.company_id = $1
         ORDER BY r.created_at DESC, r.id DESC LIMIT 100`,
        [companyId]
      ),
      this.sql.query(
        `SELECT d.*, p.name AS project_name
         FROM internal_os.client_decisions d
         LEFT JOIN internal_os.projects p ON p.id = d.project_id
         WHERE d.company_id = $1
         ORDER BY d.decided_at DESC, d.id DESC LIMIT 100`,
        [companyId]
      ),
      portalBridge.listCompanyPortalAccess(companyId),
      this.sql.query(
        `SELECT project_id, is_enabled, public_name, public_summary, external_status
         FROM client_portal.project_access WHERE company_id = $1`,
        [companyId]
      ),
      this.sql.query(
        `SELECT id, project_id, category, title, external_status, internal_priority, linked_task_id, created_by_email, updated_at
         FROM client_portal.requests WHERE company_id = $1 ORDER BY updated_at DESC LIMIT 50`,
        [companyId]
      ),
      this.sql.query(
        `SELECT f.id, f.project_id, p.name AS project_name, f.author_email, f.category, f.rating, f.comment, f.created_at
         FROM client_portal.feedback_ratings f
         LEFT JOIN internal_os.projects p ON p.id = f.project_id
         WHERE f.company_id = $1 ORDER BY f.created_at DESC LIMIT 50`,
        [companyId]
      ),
    ]);

    return {
      company: companies[0],
      contacts,
      opportunities,
      contracts,
      projects,
      meetings,
      receivables,
      notes,
      reports,
      decisions,
      portal: {
        members: portalAccess.members,
        invitations: portalAccess.invitations,
        projectAccess: portalProjectAccess,
        requests: portalRequests,
        feedbacks: portalFeedbacks,
      },
    };
  }

  public async updateClient(
    companyId: number,
    input: { name?: string; domain?: string; segment?: string; notes?: string },
    actor: { id: number; email: string }
  ): Promise<void> {
    const existing = await this.sql.query(`SELECT id FROM internal_os.companies WHERE id = $1 LIMIT 1`, [companyId]);
    if (!existing[0]) {
      throw new HttpDomainError(404, 'COMPANY_NOT_FOUND', 'Cliente não encontrado.');
    }
    await this.sql.query(
      `UPDATE internal_os.companies
       SET name = COALESCE(NULLIF($2, ''), name),
           domain = $3,
           segment = $4,
           notes = $5,
           updated_by = $6,
           updated_at = NOW()
       WHERE id = $1`,
      [
        companyId,
        (input.name || '').trim(),
        (input.domain || '').trim() || null,
        (input.segment || '').trim() || null,
        (input.notes || '').trim(),
        actor.id,
      ]
    );
    await AuditLogService.record(this.sql, {
      actorUserId: actor.id,
      actorEmail: actor.email,
      entityType: 'client_company',
      entityId: companyId,
      action: 'update',
    });
  }

  public async createClientNote(
    companyId: number,
    input: { kind?: string; title: string; body?: string },
    actor: { id: number; email: string }
  ): Promise<{ id: number }> {
    const title = input.title.trim();
    if (title.length < 2) {
      throw new HttpDomainError(400, 'INVALID_NOTE', 'Informe o título da anotação.');
    }
    const kind = ['call', 'email', 'meeting', 'note', 'task', 'follow_up'].includes(input.kind || '')
      ? String(input.kind)
      : 'note';
    const rows = await this.sql.query(
      `INSERT INTO internal_os.activities (entity_type, entity_id, kind, title, body, actor_user_id, actor_email)
       VALUES ('company', $1, $2, $3, $4, $5, $6)
       RETURNING id`,
      [companyId, kind, title, (input.body || '').trim(), actor.id, actor.email]
    );
    await AuditLogService.record(this.sql, {
      actorUserId: actor.id,
      actorEmail: actor.email,
      entityType: 'client_note',
      entityId: Number(rows[0].id),
      action: 'create',
      summary: { companyId, kind, title },
    });
    return { id: Number(rows[0].id) };
  }

  public async createClientReport(
    companyId: number,
    input: {
      projectId?: number | null;
      reportType?: string;
      healthStatus?: string;
      periodLabel?: string;
      title: string;
      summary: string;
      highlights?: string;
      risks?: string;
      nextSteps?: string;
    },
    actor: { id: number; email: string }
  ): Promise<{ id: number }> {
    const title = input.title.trim();
    const summary = input.summary.trim();
    if (title.length < 3 || summary.length < 5) {
      throw new HttpDomainError(400, 'INVALID_REPORT', 'Informe título (mín. 3) e resumo executivo (mín. 5) do report.');
    }
    const reportType = ['weekly', 'biweekly', 'monthly', 'executive', 'incident'].includes(input.reportType || '')
      ? String(input.reportType)
      : 'weekly';
    const healthStatus = ['on_track', 'attention', 'critical'].includes(input.healthStatus || '')
      ? String(input.healthStatus)
      : 'on_track';
    const projectId = input.projectId && Number(input.projectId) > 0 ? Number(input.projectId) : null;

    const rows = await this.sql.query(
      `INSERT INTO internal_os.client_reports (
         company_id, project_id, report_type, health_status, period_label, title, summary,
         highlights, risks, next_steps, author_user_id, author_email
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
       RETURNING id`,
      [
        companyId,
        projectId,
        reportType,
        healthStatus,
        (input.periodLabel || '').trim(),
        title,
        summary,
        (input.highlights || '').trim(),
        (input.risks || '').trim(),
        (input.nextSteps || '').trim(),
        actor.id,
        actor.email,
      ]
    );
    const id = Number(rows[0].id);
    await AuditLogService.record(this.sql, {
      actorUserId: actor.id,
      actorEmail: actor.email,
      entityType: 'client_report',
      entityId: id,
      action: 'create',
      summary: { companyId, reportType, healthStatus },
    });
    return { id };
  }

  public async createClientDecision(
    companyId: number,
    input: {
      projectId?: number | null;
      category?: string;
      status?: string;
      title: string;
      context?: string;
      decisionText: string;
      impact?: string;
      decidedBy?: string;
      decidedAt?: string;
    },
    actor: { id: number; email: string }
  ): Promise<{ id: number }> {
    const title = input.title.trim();
    const decisionText = input.decisionText.trim();
    if (title.length < 3 || decisionText.length < 3) {
      throw new HttpDomainError(400, 'INVALID_DECISION', 'Informe título e descrição da decisão.');
    }
    const category = ['architecture', 'scope', 'commercial', 'timeline', 'product', 'operations'].includes(
      input.category || ''
    )
      ? String(input.category)
      : 'architecture';
    const status = ['proposed', 'approved', 'superseded', 'cancelled'].includes(input.status || '')
      ? String(input.status)
      : 'approved';
    const projectId = input.projectId && Number(input.projectId) > 0 ? Number(input.projectId) : null;
    const decidedAt = input.decidedAt && /^\d{4}-\d{2}-\d{2}$/.test(input.decidedAt)
      ? input.decidedAt
      : new Date().toISOString().slice(0, 10);

    const rows = await this.sql.query(
      `INSERT INTO internal_os.client_decisions (
         company_id, project_id, category, status, title, context, decision_text,
         impact, decided_by, decided_at, created_by_email
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10::date, $11)
       RETURNING id`,
      [
        companyId,
        projectId,
        category,
        status,
        title,
        (input.context || '').trim(),
        decisionText,
        (input.impact || '').trim(),
        (input.decidedBy || actor.email).trim(),
        decidedAt,
        actor.email,
      ]
    );
    const id = Number(rows[0].id);
    await AuditLogService.record(this.sql, {
      actorUserId: actor.id,
      actorEmail: actor.email,
      entityType: 'client_decision',
      entityId: id,
      action: 'create',
      summary: { companyId, category, status },
    });
    return { id };
  }

  public async updateClientDecisionStatus(
    companyId: number,
    decisionId: number,
    status: string,
    actor: { id: number; email: string }
  ): Promise<void> {
    if (!['proposed', 'approved', 'superseded', 'cancelled'].includes(status)) {
      throw new HttpDomainError(400, 'INVALID_STATUS', 'Status de decisão inválido.');
    }
    await this.sql.query(
      `UPDATE internal_os.client_decisions
       SET status = $3, updated_at = NOW()
       WHERE id = $1 AND company_id = $2`,
      [decisionId, companyId, status]
    );
    await AuditLogService.record(this.sql, {
      actorUserId: actor.id,
      actorEmail: actor.email,
      entityType: 'client_decision',
      entityId: decisionId,
      action: `status_${status}`,
      summary: { companyId },
    });
  }
}
