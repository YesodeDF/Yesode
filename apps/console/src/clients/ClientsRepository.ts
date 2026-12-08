import {
  normalizePagination,
  resolveUnitOfWork,
  type InternalSqlRunner,
  type PaginatedResult,
} from '../internal-os/InternalOsDb.ts';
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
