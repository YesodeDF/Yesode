import { normalizePagination, type InternalSqlRunner, type PaginatedResult } from '../internal-os/InternalOsDb.ts';
import { AuditLogService } from '../audit/AuditLogService.ts';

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
    actor: { id: number; email: string }
  ): Promise<{
    companyId: number;
    contractId: number;
    projectId: number | null;
    alreadyConverted: boolean;
  }> {
    const oppRows = await this.sql.query(
      `SELECT * FROM internal_os.opportunities WHERE id = $1 LIMIT 1`,
      [input.opportunityId]
    );
    if (!oppRows[0]) {
      throw new Error('Opportunity not found.');
    }
    const opp = oppRows[0];
    const companyId = Number(opp.company_id);

    const existingContract = await this.sql.query(
      `SELECT id FROM internal_os.contracts WHERE opportunity_id = $1 LIMIT 1`,
      [input.opportunityId]
    );
    if (existingContract[0]) {
      return {
        companyId,
        contractId: Number(existingContract[0].id),
        projectId: null,
        alreadyConverted: true,
      };
    }

    if (String(opp.stage_slug) !== 'won') {
      await this.sql.query(
        `UPDATE internal_os.opportunities
         SET stage_slug = 'won', won_at = COALESCE(won_at, NOW()), updated_by = $2, updated_at = NOW()
         WHERE id = $1`,
        [input.opportunityId, actor.id]
      );
      await this.sql.query(
        `INSERT INTO internal_os.opportunity_stage_history (
           opportunity_id, from_stage, to_stage, changed_by, changed_by_email, note
         ) VALUES ($1, $2, 'won', $3, $4, 'Converted to client')`,
        [input.opportunityId, String(opp.stage_slug), actor.id, actor.email]
      );
    }

    await this.sql.query(
      `UPDATE internal_os.companies
       SET lifecycle_stage = 'client',
           client_since = COALESCE(client_since, NOW()),
           updated_by = $2,
           updated_at = NOW()
       WHERE id = $1`,
      [companyId, actor.id]
    );

    const contractRows = await this.sql.query(
      `INSERT INTO internal_os.contracts (
         company_id, opportunity_id, title, scope_summary, contract_value, currency, status, start_date, created_by
       ) VALUES ($1, $2, $3, $4, $5::numeric, $6, 'active', CURRENT_DATE, $7)
       ON CONFLICT (opportunity_id) DO NOTHING
       RETURNING id`,
      [
        companyId,
        input.opportunityId,
        (input.contractTitle || String(opp.title)).trim(),
        input.scopeSummary?.trim() || '',
        String(opp.estimated_value || '0.00'),
        String(opp.currency || 'BRL'),
        actor.id,
      ]
    );

    const contractId = contractRows[0]
      ? Number(contractRows[0].id)
      : Number(
          (
            await this.sql.query(
              `SELECT id FROM internal_os.contracts WHERE opportunity_id = $1 LIMIT 1`,
              [input.opportunityId]
            )
          )[0].id
        );

    let projectId: number | null = null;
    if (input.createProject) {
      const projRows = await this.sql.query(
        `INSERT INTO internal_os.projects (
           company_id, opportunity_id, contract_id, name, scope_summary, owner_user_id, status, start_date, created_by, updated_by
         ) VALUES ($1, $2, $3, $4, $5, $6, 'planned', CURRENT_DATE, $6, $6)
         RETURNING id`,
        [
          companyId,
          input.opportunityId,
          contractId,
          (input.projectName || String(opp.title)).trim(),
          input.scopeSummary?.trim() || '',
          actor.id,
        ]
      );
      projectId = Number(projRows[0].id);
    }

    await AuditLogService.record(this.sql, {
      actorUserId: actor.id,
      actorEmail: actor.email,
      entityType: 'client_conversion',
      entityId: companyId,
      action: 'convert_won_opportunity',
      summary: { opportunityId: input.opportunityId, contractId, projectId },
    });

    return { companyId, contractId, projectId, alreadyConverted: false };
  }

  public async getClientDetail(companyId: number): Promise<Record<string, unknown> | null> {
    const companies = await this.sql.query(
      `SELECT * FROM internal_os.companies WHERE id = $1 LIMIT 1`,
      [companyId]
    );
    if (!companies[0]) return null;
    const [contacts, opportunities, contracts, projects] = await Promise.all([
      this.sql.query(`SELECT * FROM internal_os.contacts WHERE company_id = $1 ORDER BY id DESC`, [companyId]),
      this.sql.query(`SELECT * FROM internal_os.opportunities WHERE company_id = $1 ORDER BY updated_at DESC`, [companyId]),
      this.sql.query(`SELECT * FROM internal_os.contracts WHERE company_id = $1 ORDER BY id DESC`, [companyId]),
      this.sql.query(`SELECT * FROM internal_os.projects WHERE company_id = $1 ORDER BY id DESC`, [companyId]),
    ]);
    return {
      company: companies[0],
      contacts,
      opportunities,
      contracts,
      projects,
    };
  }
}
