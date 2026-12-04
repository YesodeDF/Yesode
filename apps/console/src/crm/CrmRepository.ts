import { normalizePagination, type InternalSqlRunner, type PaginatedResult } from '../internal-os/InternalOsDb.ts';
import { AuditLogService } from '../audit/AuditLogService.ts';

export type LifecycleStage = 'lead' | 'prospect' | 'client' | 'archived';
export type LeadStatus = 'new' | 'reviewing' | 'qualified' | 'disqualified' | 'nurture' | 'converted';

export interface CompanyRecord {
  id: number;
  name: string;
  legalName: string | null;
  domain: string | null;
  segment: string | null;
  companySize: string | null;
  origin: string | null;
  lifecycleStage: LifecycleStage;
  clientSince: string | null;
  notes: string;
  createdAt: string;
}

export interface ContactRecord {
  id: number;
  companyId: number | null;
  companyName?: string | null;
  name: string;
  emailNormalized: string | null;
  phone: string | null;
  roleTitle: string | null;
  createdAt: string;
}

export interface LeadRecord {
  id: number;
  idempotencyKey: string | null;
  name: string;
  emailNormalized: string;
  phone: string | null;
  companyName: string | null;
  message: string;
  source: string;
  utmSource: string | null;
  utmMedium: string | null;
  utmCampaign: string | null;
  landingPage: string | null;
  status: LeadStatus;
  emailDeliveryStatus: 'pending' | 'sent' | 'failed';
  emailDeliveryError: string | null;
  companyId: number | null;
  contactId: number | null;
  createdAt: string;
}

export interface OpportunityRecord {
  id: number;
  companyId: number;
  companyName?: string;
  primaryContactId: number | null;
  sourceLeadId: number | null;
  title: string;
  estimatedValue: string;
  currency: string;
  stageSlug: string;
  probability: number | null;
  ownerUserId: number | null;
  nextAction: string;
  nextActionDueAt: string | null;
  expectedCloseDate: string | null;
  lossReason: string | null;
  isStalled?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface OpportunityStageHistoryRow {
  id: number;
  opportunityId: number;
  fromStage: string | null;
  toStage: string;
  changedByEmail: string | null;
  note: string | null;
  changedAt: string;
}

export interface ActivityRecord {
  id: number;
  entityType: string;
  entityId: number;
  kind: string;
  title: string;
  body: string;
  dueAt: string | null;
  completedAt: string | null;
  actorEmail: string | null;
  createdAt: string;
}

export class CrmRepository {
  private readonly sql: InternalSqlRunner;
  constructor(sql: InternalSqlRunner) {
    this.sql = sql;
  }

  public async listCompanies(params: {
    search?: string;
    stage?: string;
    page?: unknown;
    pageSize?: unknown;
  }): Promise<PaginatedResult<CompanyRecord>> {
    const { page, pageSize, offset } = normalizePagination(params.page, params.pageSize);
    const search = (params.search || '').trim();
    const stage = (params.stage || '').trim();

    const where: string[] = [];
    const values: unknown[] = [];
    if (search) {
      values.push(`%${search.toLowerCase()}%`);
      where.push(`(LOWER(name) LIKE $${values.length} OR LOWER(COALESCE(domain, '')) LIKE $${values.length})`);
    }
    if (stage) {
      values.push(stage);
      where.push(`lifecycle_stage = $${values.length}`);
    }
    const whereSql = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';

    const countRows = await this.sql.query(
      `SELECT COUNT(*)::int AS total FROM internal_os.companies ${whereSql}`,
      values
    );
    const total = Number(countRows[0]?.total || 0);

    const listValues = [...values, pageSize, offset];
    const rows = await this.sql.query(
      `SELECT id, name, legal_name, domain, segment, company_size, origin,
              lifecycle_stage, client_since, notes, created_at
       FROM internal_os.companies
       ${whereSql}
       ORDER BY updated_at DESC, id DESC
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
        companySize: r.company_size ? String(r.company_size) : null,
        origin: r.origin ? String(r.origin) : null,
        lifecycleStage: String(r.lifecycle_stage) as LifecycleStage,
        clientSince: r.client_since ? new Date(String(r.client_since)).toISOString() : null,
        notes: String(r.notes || ''),
        createdAt: new Date(String(r.created_at)).toISOString(),
      })),
    };
  }

  public async createCompany(
    input: {
      name: string;
      legalName?: string;
      domain?: string;
      segment?: string;
      companySize?: string;
      origin?: string;
      lifecycleStage?: LifecycleStage;
      notes?: string;
    },
    actor: { id: number; email: string }
  ): Promise<CompanyRecord> {
    const rows = await this.sql.query(
      `INSERT INTO internal_os.companies (
         name, legal_name, domain, segment, company_size, origin, lifecycle_stage, notes, created_by, updated_by
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $9)
       RETURNING *`,
      [
        input.name.trim(),
        input.legalName?.trim() || null,
        input.domain?.trim().toLowerCase() || null,
        input.segment?.trim() || null,
        input.companySize?.trim() || null,
        input.origin?.trim() || null,
        input.lifecycleStage || 'lead',
        input.notes || '',
        actor.id,
      ]
    );
    const r = rows[0];
    await AuditLogService.record(this.sql, {
      actorUserId: actor.id,
      actorEmail: actor.email,
      entityType: 'company',
      entityId: Number(r.id),
      action: 'create',
      summary: { name: String(r.name), lifecycleStage: String(r.lifecycle_stage) },
    });
    return {
      id: Number(r.id),
      name: String(r.name),
      legalName: r.legal_name ? String(r.legal_name) : null,
      domain: r.domain ? String(r.domain) : null,
      segment: r.segment ? String(r.segment) : null,
      companySize: r.company_size ? String(r.company_size) : null,
      origin: r.origin ? String(r.origin) : null,
      lifecycleStage: String(r.lifecycle_stage) as LifecycleStage,
      clientSince: r.client_since ? new Date(String(r.client_since)).toISOString() : null,
      notes: String(r.notes || ''),
      createdAt: new Date(String(r.created_at)).toISOString(),
    };
  }

  public async listContacts(params: {
    companyId?: number;
    search?: string;
    page?: unknown;
    pageSize?: unknown;
  }): Promise<PaginatedResult<ContactRecord>> {
    const { page, pageSize, offset } = normalizePagination(params.page, params.pageSize);
    const where: string[] = [];
    const values: unknown[] = [];

    if (params.companyId) {
      values.push(params.companyId);
      where.push(`c.company_id = $${values.length}`);
    }
    if (params.search?.trim()) {
      values.push(`%${params.search.trim().toLowerCase()}%`);
      where.push(
        `(LOWER(c.name) LIKE $${values.length} OR LOWER(COALESCE(c.email_normalized, '')) LIKE $${values.length})`
      );
    }
    const whereSql = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';
    const countRows = await this.sql.query(
      `SELECT COUNT(*)::int AS total FROM internal_os.contacts c ${whereSql}`,
      values
    );
    const total = Number(countRows[0]?.total || 0);
    const listValues = [...values, pageSize, offset];
    const rows = await this.sql.query(
      `SELECT c.id, c.company_id, co.name AS company_name, c.name, c.email_normalized,
              c.phone, c.role_title, c.created_at
       FROM internal_os.contacts c
       LEFT JOIN internal_os.companies co ON co.id = c.company_id
       ${whereSql}
       ORDER BY c.id DESC
       LIMIT $${listValues.length - 1} OFFSET $${listValues.length}`,
      listValues
    );
    return {
      total,
      page,
      pageSize,
      items: rows.map((r) => ({
        id: Number(r.id),
        companyId: r.company_id != null ? Number(r.company_id) : null,
        companyName: r.company_name ? String(r.company_name) : null,
        name: String(r.name),
        emailNormalized: r.email_normalized ? String(r.email_normalized) : null,
        phone: r.phone ? String(r.phone) : null,
        roleTitle: r.role_title ? String(r.role_title) : null,
        createdAt: new Date(String(r.created_at)).toISOString(),
      })),
    };
  }

  public async createContact(
    input: {
      companyId?: number | null;
      name: string;
      email?: string;
      phone?: string;
      roleTitle?: string;
    },
    actor: { id: number; email: string }
  ): Promise<ContactRecord> {
    const emailNorm = input.email?.trim().toLowerCase() || null;
    const rows = await this.sql.query(
      `INSERT INTO internal_os.contacts (company_id, name, email_normalized, phone, role_title, created_by, updated_by)
       VALUES ($1, $2, $3, $4, $5, $6, $6)
       ON CONFLICT (email_normalized) DO UPDATE SET
         company_id = COALESCE(EXCLUDED.company_id, internal_os.contacts.company_id),
         name = EXCLUDED.name,
         phone = COALESCE(EXCLUDED.phone, internal_os.contacts.phone),
         role_title = COALESCE(EXCLUDED.role_title, internal_os.contacts.role_title),
         updated_at = NOW()
       RETURNING *`,
      [
        input.companyId ?? null,
        input.name.trim(),
        emailNorm,
        input.phone?.trim() || null,
        input.roleTitle?.trim() || null,
        actor.id,
      ]
    );
    const r = rows[0];
    await AuditLogService.record(this.sql, {
      actorUserId: actor.id,
      actorEmail: actor.email,
      entityType: 'contact',
      entityId: Number(r.id),
      action: 'upsert',
      summary: { emailNormalized: emailNorm, companyId: r.company_id },
    });
    return {
      id: Number(r.id),
      companyId: r.company_id != null ? Number(r.company_id) : null,
      name: String(r.name),
      emailNormalized: r.email_normalized ? String(r.email_normalized) : null,
      phone: r.phone ? String(r.phone) : null,
      roleTitle: r.role_title ? String(r.role_title) : null,
      createdAt: new Date(String(r.created_at)).toISOString(),
    };
  }

  public async ingestLeadIdempotent(input: {
    idempotencyKey: string;
    name: string;
    email: string;
    phone?: string;
    companyName?: string;
    message?: string;
    source?: string;
    utmSource?: string;
    utmMedium?: string;
    utmCampaign?: string;
    landingPage?: string;
  }): Promise<{ lead: LeadRecord; deduplicated: boolean }> {
    const emailNorm = input.email.trim().toLowerCase();
    const existingRows = await this.sql.query(
      `SELECT * FROM internal_os.leads WHERE idempotency_key = $1 LIMIT 1`,
      [input.idempotencyKey]
    );
    if (existingRows[0]) {
      return { lead: this.mapLead(existingRows[0]), deduplicated: true };
    }

    // Deduplicate or create contact/company cleanly
    let companyId: number | null = null;
    if (input.companyName?.trim()) {
      const coRows = await this.sql.query(
        `SELECT id FROM internal_os.companies WHERE LOWER(name) = LOWER($1) LIMIT 1`,
        [input.companyName.trim()]
      );
      if (coRows[0]) {
        companyId = Number(coRows[0].id);
      } else {
        const insertedCo = await this.sql.query(
          `INSERT INTO internal_os.companies (name, origin, lifecycle_stage)
           VALUES ($1, $2, 'lead')
           RETURNING id`,
          [input.companyName.trim(), input.source || 'site_form']
        );
        companyId = Number(insertedCo[0].id);
      }
    }

    const contactRows = await this.sql.query(
      `INSERT INTO internal_os.contacts (company_id, name, email_normalized, phone)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (email_normalized) DO UPDATE SET
         company_id = COALESCE(internal_os.contacts.company_id, EXCLUDED.company_id),
         phone = COALESCE(internal_os.contacts.phone, EXCLUDED.phone),
         updated_at = NOW()
       RETURNING id`,
      [companyId, input.name.trim(), emailNorm, input.phone?.trim() || null]
    );
    const contactId = Number(contactRows[0].id);

    const inserted = await this.sql.query(
      `INSERT INTO internal_os.leads (
         idempotency_key, name, email_normalized, phone, company_name, message,
         source, utm_source, utm_medium, utm_campaign, landing_page,
         status, email_delivery_status, company_id, contact_id
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, 'new', 'pending', $12, $13)
       ON CONFLICT (idempotency_key) DO NOTHING
       RETURNING *`,
      [
        input.idempotencyKey,
        input.name.trim(),
        emailNorm,
        input.phone?.trim() || null,
        input.companyName?.trim() || null,
        input.message || '',
        input.source || 'site_form',
        input.utmSource || null,
        input.utmMedium || null,
        input.utmCampaign || null,
        input.landingPage || null,
        companyId,
        contactId,
      ]
    );

    if (!inserted[0]) {
      const retryExisting = await this.sql.query(
        `SELECT * FROM internal_os.leads WHERE idempotency_key = $1 LIMIT 1`,
        [input.idempotencyKey]
      );
      return { lead: this.mapLead(retryExisting[0]), deduplicated: true };
    }

    const lead = this.mapLead(inserted[0]);
    await AuditLogService.record(this.sql, {
      entityType: 'lead',
      entityId: lead.id,
      action: 'ingest',
      summary: { source: lead.source, companyId, contactId },
    });
    await this.sql.query(
      `INSERT INTO internal_os.notifications (dedup_key, kind, title, message, entity_type, entity_id, target_route)
       VALUES ($1, 'new_lead', $2, $3, 'lead', $4, '/crm')
       ON CONFLICT (dedup_key) DO NOTHING`,
      [
        `lead:${lead.id}`,
        `Novo lead: ${lead.name}`,
        `${lead.companyName || lead.emailNormalized} (${lead.source})`,
        String(lead.id),
      ]
    );

    return { lead, deduplicated: false };
  }

  public async markLeadEmailDelivery(
    leadId: number,
    status: 'sent' | 'failed',
    errorMessage?: string | null
  ): Promise<void> {
    await this.sql.query(
      `UPDATE internal_os.leads
       SET email_delivery_status = $2,
           email_delivery_error = $3,
           updated_at = NOW()
       WHERE id = $1`,
      [leadId, status, errorMessage ? errorMessage.slice(0, 300) : null]
    );
  }

  public async listLeads(params: {
    status?: string;
    search?: string;
    page?: unknown;
    pageSize?: unknown;
  }): Promise<PaginatedResult<LeadRecord>> {
    const { page, pageSize, offset } = normalizePagination(params.page, params.pageSize);
    const where: string[] = [];
    const values: unknown[] = [];

    if (params.status?.trim()) {
      values.push(params.status.trim());
      where.push(`status = $${values.length}`);
    }
    if (params.search?.trim()) {
      values.push(`%${params.search.trim().toLowerCase()}%`);
      where.push(
        `(LOWER(name) LIKE $${values.length} OR LOWER(email_normalized) LIKE $${values.length} OR LOWER(COALESCE(company_name, '')) LIKE $${values.length})`
      );
    }
    const whereSql = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';
    const countRows = await this.sql.query(
      `SELECT COUNT(*)::int AS total FROM internal_os.leads ${whereSql}`,
      values
    );
    const total = Number(countRows[0]?.total || 0);
    const listValues = [...values, pageSize, offset];
    const rows = await this.sql.query(
      `SELECT * FROM internal_os.leads ${whereSql} ORDER BY created_at DESC, id DESC LIMIT $${listValues.length - 1} OFFSET $${listValues.length}`,
      listValues
    );
    return { total, page, pageSize, items: rows.map((r) => this.mapLead(r)) };
  }

  public async triageLead(
    leadId: number,
    status: LeadStatus,
    actor: { id: number; email: string }
  ): Promise<LeadRecord | null> {
    const rows = await this.sql.query(
      `UPDATE internal_os.leads SET status = $2, updated_at = NOW() WHERE id = $1 RETURNING *`,
      [leadId, status]
    );
    if (!rows[0]) return null;
    await AuditLogService.record(this.sql, {
      actorUserId: actor.id,
      actorEmail: actor.email,
      entityType: 'lead',
      entityId: leadId,
      action: 'triage',
      summary: { status },
    });
    return this.mapLead(rows[0]);
  }

  public async listPipelineStages(): Promise<
    Array<{ slug: string; label: string; sortOrder: number; isClosed: boolean; isWon: boolean }>
  > {
    const rows = await this.sql.query(
      `SELECT slug, label, sort_order, is_closed, is_won FROM internal_os.pipeline_stages ORDER BY sort_order ASC`
    );
    return rows.map((r) => ({
      slug: String(r.slug),
      label: String(r.label),
      sortOrder: Number(r.sort_order),
      isClosed: Boolean(r.is_closed),
      isWon: Boolean(r.is_won),
    }));
  }

  public async listOpportunities(params: {
    stage?: string;
    search?: string;
    onlyStalled?: boolean;
    page?: unknown;
    pageSize?: unknown;
  }): Promise<PaginatedResult<OpportunityRecord>> {
    const { page, pageSize, offset } = normalizePagination(params.page, params.pageSize);
    const where: string[] = [];
    const values: unknown[] = [];

    if (params.stage?.trim()) {
      values.push(params.stage.trim());
      where.push(`o.stage_slug = $${values.length}`);
    }
    if (params.search?.trim()) {
      values.push(`%${params.search.trim().toLowerCase()}%`);
      where.push(
        `(LOWER(o.title) LIKE $${values.length} OR LOWER(co.name) LIKE $${values.length})`
      );
    }
    if (params.onlyStalled) {
      where.push(
        `o.stage_slug NOT IN ('won', 'lost') AND (TRIM(o.next_action) = '' OR o.updated_at < NOW() - INTERVAL '7 days')`
      );
    }

    const whereSql = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';
    const countRows = await this.sql.query(
      `SELECT COUNT(*)::int AS total
       FROM internal_os.opportunities o
       JOIN internal_os.companies co ON co.id = o.company_id
       ${whereSql}`,
      values
    );
    const total = Number(countRows[0]?.total || 0);
    const listValues = [...values, pageSize, offset];
    const rows = await this.sql.query(
      `SELECT o.*, co.name AS company_name,
              (o.stage_slug NOT IN ('won', 'lost') AND (TRIM(o.next_action) = '' OR o.updated_at < NOW() - INTERVAL '7 days')) AS is_stalled
       FROM internal_os.opportunities o
       JOIN internal_os.companies co ON co.id = o.company_id
       ${whereSql}
       ORDER BY o.updated_at DESC, o.id DESC
       LIMIT $${listValues.length - 1} OFFSET $${listValues.length}`,
      listValues
    );
    return {
      total,
      page,
      pageSize,
      items: rows.map((r) => ({
        id: Number(r.id),
        companyId: Number(r.company_id),
        companyName: String(r.company_name),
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
        isStalled: Boolean(r.is_stalled),
        createdAt: new Date(String(r.created_at)).toISOString(),
        updatedAt: new Date(String(r.updated_at)).toISOString(),
      })),
    };
  }

  public async createOpportunity(
    input: {
      companyId: number;
      primaryContactId?: number | null;
      sourceLeadId?: number | null;
      title: string;
      estimatedValue?: string | number;
      currency?: string;
      stageSlug?: string;
      nextAction?: string;
      nextActionDueAt?: string | null;
      expectedCloseDate?: string | null;
    },
    actor: { id: number; email: string }
  ): Promise<OpportunityRecord> {
    const stageSlug = input.stageSlug || 'qualified';
    const rows = await this.sql.query(
      `INSERT INTO internal_os.opportunities (
         company_id, primary_contact_id, source_lead_id, title, estimated_value, currency,
         stage_slug, owner_user_id, next_action, next_action_due_at, expected_close_date, created_by, updated_by
       ) VALUES ($1, $2, $3, $4, $5::numeric, $6, $7, $8, $9, $10, $11, $8, $8)
       RETURNING *`,
      [
        input.companyId,
        input.primaryContactId ?? null,
        input.sourceLeadId ?? null,
        input.title.trim(),
        String(input.estimatedValue ?? '0.00'),
        (input.currency || 'BRL').toUpperCase(),
        stageSlug,
        actor.id,
        input.nextAction?.trim() || '',
        input.nextActionDueAt || null,
        input.expectedCloseDate || null,
      ]
    );
    const r = rows[0];
    const oppId = Number(r.id);

    await this.sql.query(
      `INSERT INTO internal_os.opportunity_stage_history (
         opportunity_id, from_stage, to_stage, changed_by, changed_by_email, note
       ) VALUES ($1, NULL, $2, $3, $4, 'Created opportunity')`,
      [oppId, stageSlug, actor.id, actor.email]
    );
    if (input.sourceLeadId) {
      await this.sql.query(
        `UPDATE internal_os.leads SET status = 'converted', updated_at = NOW() WHERE id = $1`,
        [input.sourceLeadId]
      );
    }
    await AuditLogService.record(this.sql, {
      actorUserId: actor.id,
      actorEmail: actor.email,
      entityType: 'opportunity',
      entityId: oppId,
      action: 'create',
      summary: { stageSlug, estimatedValue: String(r.estimated_value), currency: String(r.currency) },
    });

    return {
      id: oppId,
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

  public async moveOpportunityStage(
    opportunityId: number,
    input: { toStage: string; note?: string; lossReason?: string; nextAction?: string },
    actor: { id: number; email: string }
  ): Promise<OpportunityRecord | null> {
    const existing = await this.sql.query(
      `SELECT * FROM internal_os.opportunities WHERE id = $1 LIMIT 1`,
      [opportunityId]
    );
    if (!existing[0]) return null;
    const fromStage = String(existing[0].stage_slug);

    const rows = await this.sql.query(
      `UPDATE internal_os.opportunities
       SET stage_slug = $2,
           loss_reason = COALESCE($3, loss_reason),
           next_action = COALESCE($4, next_action),
           won_at = CASE WHEN $2 = 'won' THEN COALESCE(won_at, NOW()) ELSE won_at END,
           lost_at = CASE WHEN $2 = 'lost' THEN COALESCE(lost_at, NOW()) ELSE lost_at END,
           updated_by = $5,
           updated_at = NOW()
       WHERE id = $1
       RETURNING *`,
      [
        opportunityId,
        input.toStage,
        input.lossReason?.trim() || null,
        input.nextAction !== undefined ? input.nextAction.trim() : null,
        actor.id,
      ]
    );

    await this.sql.query(
      `INSERT INTO internal_os.opportunity_stage_history (
         opportunity_id, from_stage, to_stage, changed_by, changed_by_email, note
       ) VALUES ($1, $2, $3, $4, $5, $6)`,
      [opportunityId, fromStage, input.toStage, actor.id, actor.email, input.note?.trim() || null]
    );
    await AuditLogService.record(this.sql, {
      actorUserId: actor.id,
      actorEmail: actor.email,
      entityType: 'opportunity',
      entityId: opportunityId,
      action: 'stage_change',
      summary: { fromStage, toStage: input.toStage, lossReason: input.lossReason || null },
    });

    const r = rows[0];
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

  public async getOpportunityHistory(opportunityId: number): Promise<OpportunityStageHistoryRow[]> {
    const rows = await this.sql.query(
      `SELECT id, opportunity_id, from_stage, to_stage, changed_by_email, note, changed_at
       FROM internal_os.opportunity_stage_history
       WHERE opportunity_id = $1
       ORDER BY changed_at DESC, id DESC`,
      [opportunityId]
    );
    return rows.map((r) => ({
      id: Number(r.id),
      opportunityId: Number(r.opportunity_id),
      fromStage: r.from_stage ? String(r.from_stage) : null,
      toStage: String(r.to_stage),
      changedByEmail: r.changed_by_email ? String(r.changed_by_email) : null,
      note: r.note ? String(r.note) : null,
      changedAt: new Date(String(r.changed_at)).toISOString(),
    }));
  }

  public async listActivities(entityType: string, entityId: number): Promise<ActivityRecord[]> {
    const rows = await this.sql.query(
      `SELECT id, entity_type, entity_id, kind, title, body, due_at, completed_at, actor_email, created_at
       FROM internal_os.activities
       WHERE entity_type = $1 AND entity_id = $2
       ORDER BY created_at DESC, id DESC`,
      [entityType, entityId]
    );
    return rows.map((r) => ({
      id: Number(r.id),
      entityType: String(r.entity_type),
      entityId: Number(r.entity_id),
      kind: String(r.kind),
      title: String(r.title),
      body: String(r.body || ''),
      dueAt: r.due_at ? new Date(String(r.due_at)).toISOString() : null,
      completedAt: r.completed_at ? new Date(String(r.completed_at)).toISOString() : null,
      actorEmail: r.actor_email ? String(r.actor_email) : null,
      createdAt: new Date(String(r.created_at)).toISOString(),
    }));
  }

  public async createActivity(
    input: { entityType: string; entityId: number; kind: string; title: string; body?: string; dueAt?: string | null },
    actor: { id: number; email: string }
  ): Promise<ActivityRecord> {
    const rows = await this.sql.query(
      `INSERT INTO internal_os.activities (entity_type, entity_id, kind, title, body, due_at, actor_user_id, actor_email)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING *`,
      [
        input.entityType,
        input.entityId,
        input.kind,
        input.title.trim(),
        input.body || '',
        input.dueAt || null,
        actor.id,
        actor.email,
      ]
    );
    const r = rows[0];
    return {
      id: Number(r.id),
      entityType: String(r.entity_type),
      entityId: Number(r.entity_id),
      kind: String(r.kind),
      title: String(r.title),
      body: String(r.body || ''),
      dueAt: r.due_at ? new Date(String(r.due_at)).toISOString() : null,
      completedAt: r.completed_at ? new Date(String(r.completed_at)).toISOString() : null,
      actorEmail: r.actor_email ? String(r.actor_email) : null,
      createdAt: new Date(String(r.created_at)).toISOString(),
    };
  }

  private mapLead(r: Record<string, unknown>): LeadRecord {
    return {
      id: Number(r.id),
      idempotencyKey: r.idempotency_key ? String(r.idempotency_key) : null,
      name: String(r.name),
      emailNormalized: String(r.email_normalized),
      phone: r.phone ? String(r.phone) : null,
      companyName: r.company_name ? String(r.company_name) : null,
      message: String(r.message || ''),
      source: String(r.source || 'site_form'),
      utmSource: r.utm_source ? String(r.utm_source) : null,
      utmMedium: r.utm_medium ? String(r.utm_medium) : null,
      utmCampaign: r.utm_campaign ? String(r.utm_campaign) : null,
      landingPage: r.landing_page ? String(r.landing_page) : null,
      status: String(r.status) as LeadStatus,
      emailDeliveryStatus: String(r.email_delivery_status) as 'pending' | 'sent' | 'failed',
      emailDeliveryError: r.email_delivery_error ? String(r.email_delivery_error) : null,
      companyId: r.company_id != null ? Number(r.company_id) : null,
      contactId: r.contact_id != null ? Number(r.contact_id) : null,
      createdAt: new Date(String(r.created_at)).toISOString(),
    };
  }
}
