import type { SqlExecutor } from '../../platform/persistence/UnitOfWork.ts';
import { Opportunity, type PipelineStage } from '../domain/Opportunity.ts';
import type {
  ClientConversionPort,
  CrmPersistencePort,
  OpportunityDto,
} from '../application/CrmUseCases.ts';

function mapOpportunityRow(r: Record<string, unknown>): OpportunityDto {
  return {
    id: Number(r.id),
    companyId: Number(r.company_id),
    primaryContactId: r.primary_contact_id != null ? Number(r.primary_contact_id) : null,
    sourceLeadId: r.source_lead_id != null ? Number(r.source_lead_id) : null,
    title: String(r.title),
    estimatedValue: String(r.estimated_value),
    currency: String(r.currency),
    stageSlug: String(r.stage_slug),
    probability: r.probability != null ? Number(r.probability) : null,
    ownerUserId: r.owner_user_id != null ? Number(r.owner_user_id) : null,
    nextAction: String(r.next_action || ''),
    nextActionDueAt: r.next_action_due_at ? new Date(String(r.next_action_due_at)).toISOString() : null,
    expectedCloseDate: r.expected_close_date ? String(r.expected_close_date).slice(0, 10) : null,
    lossReason: r.loss_reason ? String(r.loss_reason) : null,
    createdAt: new Date(String(r.created_at)).toISOString(),
    updatedAt: new Date(String(r.updated_at)).toISOString(),
  };
}

export class PostgresCrmPersistenceAdapter implements CrmPersistencePort, ClientConversionPort {
  public async insertOpportunity(
    tx: SqlExecutor,
    input: {
      companyId: number;
      primaryContactId: number | null;
      sourceLeadId: number | null;
      title: string;
      estimatedValue: string;
      currency: string;
      stageSlug: PipelineStage;
      ownerUserId: number;
      nextAction: string;
      nextActionDueAt: string | null;
      expectedCloseDate: string | null;
    },
  ): Promise<OpportunityDto> {
    const rows = await tx.query(
      `INSERT INTO internal_os.opportunities (
         company_id, primary_contact_id, source_lead_id, title, estimated_value, currency,
         stage_slug, owner_user_id, next_action, next_action_due_at, expected_close_date, created_by, updated_by
       ) VALUES ($1, $2, $3, $4, $5::numeric, $6, $7, $8, $9, $10, $11, $8, $8)
       RETURNING *`,
      [
        input.companyId,
        input.primaryContactId,
        input.sourceLeadId,
        input.title,
        input.estimatedValue,
        input.currency,
        input.stageSlug,
        input.ownerUserId,
        input.nextAction,
        input.nextActionDueAt,
        input.expectedCloseDate,
      ],
    );
    return mapOpportunityRow(rows[0]);
  }

  public async findOpportunityForUpdate(
    tx: SqlExecutor,
    opportunityId: number,
  ): Promise<Opportunity | null> {
    const rows = await tx.query(
      `SELECT * FROM internal_os.opportunities WHERE id = $1 LIMIT 1 FOR UPDATE`,
      [opportunityId],
    );
    const r = rows[0];
    if (!r) return null;
    return Opportunity.rehydrate({
      id: Number(r.id),
      companyId: Number(r.company_id),
      primaryContactId: r.primary_contact_id != null ? Number(r.primary_contact_id) : null,
      sourceLeadId: r.source_lead_id != null ? Number(r.source_lead_id) : null,
      title: String(r.title),
      estimatedValue: String(r.estimated_value || '0.00'),
      currency: String(r.currency || 'BRL'),
      stage: String(r.stage_slug) as PipelineStage,
      nextAction: String(r.next_action || ''),
      lossReason: r.loss_reason ? String(r.loss_reason) : null,
    });
  }

  public async saveOpportunityStage(
    tx: SqlExecutor,
    opportunity: Opportunity,
    actorId: number,
  ): Promise<OpportunityDto> {
    const rows = await tx.query(
      `UPDATE internal_os.opportunities
       SET stage_slug = $2,
           loss_reason = $3,
           next_action = $4,
           won_at = CASE WHEN $2 = 'won' THEN COALESCE(won_at, NOW()) ELSE won_at END,
           lost_at = CASE WHEN $2 = 'lost' THEN COALESCE(lost_at, NOW()) ELSE lost_at END,
           updated_by = $5,
           updated_at = NOW()
       WHERE id = $1
       RETURNING *`,
      [opportunity.id, opportunity.stage, opportunity.lossReason, opportunity.nextAction, actorId],
    );
    return mapOpportunityRow(rows[0]);
  }

  public async recordStageHistory(
    tx: SqlExecutor,
    input: {
      opportunityId: number;
      fromStage: PipelineStage | null;
      toStage: PipelineStage;
      actorId: number;
      actorEmail: string;
      note: string | null;
    },
  ): Promise<void> {
    await tx.query(
      `INSERT INTO internal_os.opportunity_stage_history (
         opportunity_id, from_stage, to_stage, changed_by, changed_by_email, note
       ) VALUES ($1, $2, $3, $4, $5, $6)`,
      [
        input.opportunityId,
        input.fromStage,
        input.toStage,
        input.actorId,
        input.actorEmail,
        input.note,
      ],
    );
  }

  public async markLeadConverted(tx: SqlExecutor, leadId: number): Promise<void> {
    await tx.query(
      `UPDATE internal_os.leads SET status = 'converted', updated_at = NOW() WHERE id = $1`,
      [leadId],
    );
  }

  public async findContractIdByOpportunity(
    tx: SqlExecutor,
    opportunityId: number,
  ): Promise<number | null> {
    const rows = await tx.query(
      `SELECT id FROM internal_os.contracts WHERE opportunity_id = $1 LIMIT 1`,
      [opportunityId],
    );
    return rows[0] ? Number(rows[0].id) : null;
  }

  public async promoteCompanyToClient(
    tx: SqlExecutor,
    companyId: number,
    actorId: number,
  ): Promise<void> {
    await tx.query(
      `UPDATE internal_os.companies
       SET lifecycle_stage = 'client',
           client_since = COALESCE(client_since, NOW()),
           updated_by = $2,
           updated_at = NOW()
       WHERE id = $1`,
      [companyId, actorId],
    );
  }

  public async createContractIdempotent(
    tx: SqlExecutor,
    input: {
      companyId: number;
      opportunityId: number;
      title: string;
      scopeSummary: string;
      contractValue: string;
      currency: string;
      actorId: number;
    },
  ): Promise<number> {
    const inserted = await tx.query(
      `INSERT INTO internal_os.contracts (
         company_id, opportunity_id, title, scope_summary, contract_value, currency, status, start_date, created_by
       ) VALUES ($1, $2, $3, $4, $5::numeric, $6, 'active', CURRENT_DATE, $7)
       ON CONFLICT (opportunity_id) DO NOTHING
       RETURNING id`,
      [
        input.companyId,
        input.opportunityId,
        input.title,
        input.scopeSummary,
        input.contractValue,
        input.currency,
        input.actorId,
      ],
    );
    if (inserted[0]) return Number(inserted[0].id);
    const existing = await this.findContractIdByOpportunity(tx, input.opportunityId);
    if (existing === null) throw new Error('Contract creation failed.');
    return existing;
  }

  public async createInitialProject(
    tx: SqlExecutor,
    input: {
      companyId: number;
      opportunityId: number;
      contractId: number;
      name: string;
      scopeSummary: string;
      actorId: number;
    },
  ): Promise<number> {
    const rows = await tx.query(
      `INSERT INTO internal_os.projects (
         company_id, opportunity_id, contract_id, name, scope_summary, owner_user_id, status, start_date, created_by, updated_by
       ) VALUES ($1, $2, $3, $4, $5, $6, 'planned', CURRENT_DATE, $6, $6)
       RETURNING id`,
      [
        input.companyId,
        input.opportunityId,
        input.contractId,
        input.name,
        input.scopeSummary,
        input.actorId,
      ],
    );
    return Number(rows[0].id);
  }
}
