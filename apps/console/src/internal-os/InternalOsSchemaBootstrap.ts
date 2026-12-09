import type { InternalSqlRunner } from './InternalOsDb.ts';

let internalSchemaVerified = false;
let inFlightInternalSchema: Promise<void> | null = null;

export function resetInternalOsSchemaCacheForTests(): void {
  internalSchemaVerified = false;
  inFlightInternalSchema = null;
}

export const INTERNAL_OS_DDL_STATEMENTS: string[] = [
  `CREATE SCHEMA IF NOT EXISTS internal_os`,
  `CREATE TABLE IF NOT EXISTS internal_os.roles (
    slug TEXT PRIMARY KEY CHECK (slug IN ('owner', 'admin', 'member', 'viewer')),
    name TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT ''
  )`,
  `INSERT INTO internal_os.roles (slug, name, description) VALUES
    ('owner', 'Owner', 'Acesso total ao Internal OS, usuários, papéis e configurações críticas'),
    ('admin', 'Admin', 'Operação completa de CRM, Clientes, Projetos, Reuniões e Financeiro'),
    ('member', 'Member', 'Operação diária de CRM, Projetos e Reuniões'),
    ('viewer', 'Viewer', 'Acesso somente leitura aos módulos internos')
  ON CONFLICT (slug) DO NOTHING`,
  `CREATE TABLE IF NOT EXISTS internal_os.user_roles (
    admin_user_id INTEGER PRIMARY KEY,
    role_slug TEXT NOT NULL REFERENCES internal_os.roles(slug),
    assigned_by INTEGER,
    assigned_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE TABLE IF NOT EXISTS internal_os.audit_logs (
    id BIGSERIAL PRIMARY KEY,
    actor_user_id INTEGER,
    actor_email TEXT,
    entity_type TEXT NOT NULL,
    entity_id TEXT NOT NULL,
    action TEXT NOT NULL,
    summary JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE INDEX IF NOT EXISTS idx_internal_os_audit_entity ON internal_os.audit_logs (entity_type, entity_id, created_at DESC)`,
  `CREATE TABLE IF NOT EXISTS internal_os.company_settings (
    id INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
    company_name TEXT NOT NULL DEFAULT 'Yesode Consultoria e Serviços de Tecnologia LTDA',
    legal_name TEXT NOT NULL DEFAULT 'YESODE CONSULTORIA E SERVIÇOS DE TECNOLOGIA LTDA',
    tax_id TEXT NOT NULL DEFAULT '53.649.336/0001-38',
    default_currency TEXT NOT NULL DEFAULT 'BRL',
    timezone TEXT NOT NULL DEFAULT 'America/Sao_Paulo',
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `INSERT INTO internal_os.company_settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING`,
  `CREATE TABLE IF NOT EXISTS internal_os.notification_preferences (
    admin_user_id INTEGER PRIMARY KEY,
    notify_new_lead BOOLEAN NOT NULL DEFAULT TRUE,
    notify_overdue_task BOOLEAN NOT NULL DEFAULT TRUE,
    notify_overdue_receivable BOOLEAN NOT NULL DEFAULT TRUE,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE TABLE IF NOT EXISTS internal_os.companies (
    id BIGSERIAL PRIMARY KEY,
    name TEXT NOT NULL,
    legal_name TEXT,
    domain TEXT,
    segment TEXT,
    company_size TEXT,
    origin TEXT,
    lifecycle_stage TEXT NOT NULL DEFAULT 'lead' CHECK (lifecycle_stage IN ('lead', 'prospect', 'client', 'archived')),
    client_since TIMESTAMPTZ,
    account_owner_id INTEGER,
    notes TEXT NOT NULL DEFAULT '',
    created_by INTEGER,
    updated_by INTEGER,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE INDEX IF NOT EXISTS idx_internal_os_companies_stage ON internal_os.companies (lifecycle_stage, name)`,
  `CREATE TABLE IF NOT EXISTS internal_os.contacts (
    id BIGSERIAL PRIMARY KEY,
    company_id BIGINT REFERENCES internal_os.companies(id) ON DELETE SET NULL,
    name TEXT NOT NULL,
    email_normalized TEXT UNIQUE,
    phone TEXT,
    role_title TEXT,
    preferred_channel TEXT DEFAULT 'email',
    consent_notes TEXT,
    created_by INTEGER,
    updated_by INTEGER,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE TABLE IF NOT EXISTS internal_os.leads (
    id BIGSERIAL PRIMARY KEY,
    idempotency_key TEXT UNIQUE,
    name TEXT NOT NULL,
    email_normalized TEXT NOT NULL,
    phone TEXT,
    company_name TEXT,
    message TEXT NOT NULL DEFAULT '',
    source TEXT NOT NULL DEFAULT 'site_form',
    utm_source TEXT,
    utm_medium TEXT,
    utm_campaign TEXT,
    landing_page TEXT,
    status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'reviewing', 'qualified', 'disqualified', 'nurture', 'converted')),
    email_delivery_status TEXT NOT NULL DEFAULT 'pending' CHECK (email_delivery_status IN ('pending', 'sent', 'failed')),
    email_delivery_error TEXT,
    company_id BIGINT REFERENCES internal_os.companies(id) ON DELETE SET NULL,
    contact_id BIGINT REFERENCES internal_os.contacts(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE INDEX IF NOT EXISTS idx_internal_os_leads_status ON internal_os.leads (status, created_at DESC)`,
  `CREATE TABLE IF NOT EXISTS internal_os.activities (
    id BIGSERIAL PRIMARY KEY,
    entity_type TEXT NOT NULL CHECK (entity_type IN ('lead', 'company', 'contact', 'opportunity', 'project', 'meeting')),
    entity_id BIGINT NOT NULL,
    kind TEXT NOT NULL CHECK (kind IN ('call', 'email', 'meeting', 'note', 'task', 'follow_up')),
    title TEXT NOT NULL,
    body TEXT NOT NULL DEFAULT '',
    due_at TIMESTAMPTZ,
    completed_at TIMESTAMPTZ,
    actor_user_id INTEGER,
    actor_email TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE INDEX IF NOT EXISTS idx_internal_os_activities_entity ON internal_os.activities (entity_type, entity_id, created_at DESC)`,
  `CREATE TABLE IF NOT EXISTS internal_os.pipeline_stages (
    slug TEXT PRIMARY KEY,
    label TEXT NOT NULL,
    sort_order INTEGER NOT NULL,
    is_closed BOOLEAN NOT NULL DEFAULT FALSE,
    is_won BOOLEAN NOT NULL DEFAULT FALSE
  )`,
  `INSERT INTO internal_os.pipeline_stages (slug, label, sort_order, is_closed, is_won) VALUES
    ('new_lead', 'Novo lead', 1, FALSE, FALSE),
    ('triage', 'Triagem', 2, FALSE, FALSE),
    ('qualified', 'Qualificado', 3, FALSE, FALSE),
    ('discovery', 'Diagnóstico / Reunião', 4, FALSE, FALSE),
    ('proposal_sent', 'Proposta enviada', 5, FALSE, FALSE),
    ('negotiation', 'Negociação', 6, FALSE, FALSE),
    ('won', 'Ganho', 7, TRUE, TRUE),
    ('lost', 'Perdido', 8, TRUE, FALSE)
  ON CONFLICT (slug) DO NOTHING`,
  `CREATE TABLE IF NOT EXISTS internal_os.opportunities (
    id BIGSERIAL PRIMARY KEY,
    company_id BIGINT NOT NULL REFERENCES internal_os.companies(id),
    primary_contact_id BIGINT REFERENCES internal_os.contacts(id) ON DELETE SET NULL,
    source_lead_id BIGINT REFERENCES internal_os.leads(id) ON DELETE SET NULL,
    title TEXT NOT NULL,
    estimated_value NUMERIC(14,2) NOT NULL DEFAULT 0.00,
    currency TEXT NOT NULL DEFAULT 'BRL',
    stage_slug TEXT NOT NULL DEFAULT 'qualified' REFERENCES internal_os.pipeline_stages(slug),
    probability INTEGER CHECK (probability IS NULL OR (probability BETWEEN 0 AND 100)),
    owner_user_id INTEGER,
    next_action TEXT NOT NULL DEFAULT '',
    next_action_due_at TIMESTAMPTZ,
    expected_close_date DATE,
    loss_reason TEXT,
    won_at TIMESTAMPTZ,
    lost_at TIMESTAMPTZ,
    created_by INTEGER,
    updated_by INTEGER,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE INDEX IF NOT EXISTS idx_internal_os_opps_stage ON internal_os.opportunities (stage_slug, updated_at DESC)`,
  `CREATE TABLE IF NOT EXISTS internal_os.opportunity_stage_history (
    id BIGSERIAL PRIMARY KEY,
    opportunity_id BIGINT NOT NULL REFERENCES internal_os.opportunities(id) ON DELETE CASCADE,
    from_stage TEXT,
    to_stage TEXT NOT NULL,
    changed_by INTEGER,
    changed_by_email TEXT,
    note TEXT,
    changed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE TABLE IF NOT EXISTS internal_os.contracts (
    id BIGSERIAL PRIMARY KEY,
    company_id BIGINT NOT NULL REFERENCES internal_os.companies(id),
    opportunity_id BIGINT UNIQUE REFERENCES internal_os.opportunities(id) ON DELETE SET NULL,
    title TEXT NOT NULL,
    scope_summary TEXT NOT NULL DEFAULT '',
    contract_value NUMERIC(14,2) NOT NULL DEFAULT 0.00,
    currency TEXT NOT NULL DEFAULT 'BRL',
    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('draft', 'active', 'completed', 'cancelled')),
    start_date DATE,
    end_date DATE,
    created_by INTEGER,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE TABLE IF NOT EXISTS internal_os.projects (
    id BIGSERIAL PRIMARY KEY,
    company_id BIGINT NOT NULL REFERENCES internal_os.companies(id),
    opportunity_id BIGINT REFERENCES internal_os.opportunities(id) ON DELETE SET NULL,
    contract_id BIGINT REFERENCES internal_os.contracts(id) ON DELETE SET NULL,
    name TEXT NOT NULL,
    scope_summary TEXT NOT NULL DEFAULT '',
    owner_user_id INTEGER,
    status TEXT NOT NULL DEFAULT 'planned' CHECK (status IN ('planned', 'active', 'on_hold', 'at_risk', 'completed', 'cancelled')),
    priority TEXT NOT NULL DEFAULT 'medium' CHECK (priority IN ('low', 'medium', 'high', 'critical')),
    start_date DATE,
    target_end_date DATE,
    created_by INTEGER,
    updated_by INTEGER,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE INDEX IF NOT EXISTS idx_internal_os_projects_status ON internal_os.projects (status, target_end_date)`,
  `CREATE TABLE IF NOT EXISTS internal_os.milestones (
    id BIGSERIAL PRIMARY KEY,
    project_id BIGINT NOT NULL REFERENCES internal_os.projects(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    due_date DATE,
    completed_at TIMESTAMPTZ,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'in_progress', 'completed', 'delayed')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE TABLE IF NOT EXISTS internal_os.tasks (
    id BIGSERIAL PRIMARY KEY,
    project_id BIGINT REFERENCES internal_os.projects(id) ON DELETE CASCADE,
    milestone_id BIGINT REFERENCES internal_os.milestones(id) ON DELETE SET NULL,
    title TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    assignee_user_id INTEGER,
    priority TEXT NOT NULL DEFAULT 'medium' CHECK (priority IN ('low', 'medium', 'high', 'critical')),
    status TEXT NOT NULL DEFAULT 'todo' CHECK (status IN ('backlog', 'todo', 'in_progress', 'blocked', 'review', 'done', 'cancelled')),
    due_date DATE,
    blocked_reason TEXT,
    created_by INTEGER,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE INDEX IF NOT EXISTS idx_internal_os_tasks_due ON internal_os.tasks (status, due_date)`,
  `CREATE TABLE IF NOT EXISTS internal_os.project_updates (
    id BIGSERIAL PRIMARY KEY,
    project_id BIGINT NOT NULL REFERENCES internal_os.projects(id) ON DELETE CASCADE,
    kind TEXT NOT NULL CHECK (kind IN ('status', 'blocker', 'scope_change')),
    summary TEXT NOT NULL,
    actor_user_id INTEGER,
    actor_email TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE TABLE IF NOT EXISTS internal_os.meetings (
    id BIGSERIAL PRIMARY KEY,
    title TEXT NOT NULL,
    scheduled_at TIMESTAMPTZ NOT NULL,
    timezone TEXT NOT NULL DEFAULT 'America/Sao_Paulo',
    location_or_link TEXT,
    participants TEXT[] NOT NULL DEFAULT '{}',
    agenda TEXT NOT NULL DEFAULT '',
    notes TEXT NOT NULL DEFAULT '',
    decisions TEXT NOT NULL DEFAULT '',
    company_id BIGINT REFERENCES internal_os.companies(id) ON DELETE SET NULL,
    contact_id BIGINT REFERENCES internal_os.contacts(id) ON DELETE SET NULL,
    opportunity_id BIGINT REFERENCES internal_os.opportunities(id) ON DELETE SET NULL,
    project_id BIGINT REFERENCES internal_os.projects(id) ON DELETE SET NULL,
    status TEXT NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled', 'completed', 'cancelled')),
    created_by INTEGER,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE TABLE IF NOT EXISTS internal_os.meeting_followups (
    id BIGSERIAL PRIMARY KEY,
    meeting_id BIGINT NOT NULL REFERENCES internal_os.meetings(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    assignee_user_id INTEGER,
    due_date DATE,
    converted_task_id BIGINT REFERENCES internal_os.tasks(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE TABLE IF NOT EXISTS internal_os.financial_accounts (
    id BIGSERIAL PRIMARY KEY,
    name TEXT NOT NULL UNIQUE,
    kind TEXT NOT NULL DEFAULT 'checking' CHECK (kind IN ('checking', 'wallet', 'reserve')),
    currency TEXT NOT NULL DEFAULT 'BRL',
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `INSERT INTO internal_os.financial_accounts (name, kind, currency) VALUES ('Conta Principal PJ', 'checking', 'BRL') ON CONFLICT (name) DO NOTHING`,
  `CREATE TABLE IF NOT EXISTS internal_os.financial_categories (
    id BIGSERIAL PRIMARY KEY,
    name TEXT NOT NULL,
    direction TEXT NOT NULL CHECK (direction IN ('inflow', 'outflow')),
    UNIQUE (name, direction)
  )`,
  `INSERT INTO internal_os.financial_categories (name, direction) VALUES
    ('Projetos & Engenharia', 'inflow'),
    ('Retainer / Recorrência', 'inflow'),
    ('Infraestrutura & Cloud', 'outflow'),
    ('Ferramentas & SaaS', 'outflow'),
    ('Serviços de Terceiros', 'outflow'),
    ('Impostos & Contabilidade', 'outflow')
  ON CONFLICT (name, direction) DO NOTHING`,
  `CREATE TABLE IF NOT EXISTS internal_os.receivables (
    id BIGSERIAL PRIMARY KEY,
    company_id BIGINT NOT NULL REFERENCES internal_os.companies(id),
    project_id BIGINT REFERENCES internal_os.projects(id) ON DELETE SET NULL,
    category_id BIGINT REFERENCES internal_os.financial_categories(id) ON DELETE SET NULL,
    description TEXT NOT NULL,
    expected_amount NUMERIC(14,2) NOT NULL CHECK (expected_amount >= 0),
    received_amount NUMERIC(14,2) NOT NULL DEFAULT 0.00 CHECK (received_amount >= 0),
    currency TEXT NOT NULL DEFAULT 'BRL',
    due_date DATE NOT NULL,
    status TEXT NOT NULL DEFAULT 'planned' CHECK (status IN ('planned', 'invoiced', 'partial', 'paid', 'overdue', 'cancelled')),
    invoice_ref TEXT,
    created_by INTEGER,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE INDEX IF NOT EXISTS idx_internal_os_receivables_due ON internal_os.receivables (status, due_date)`,
  `CREATE TABLE IF NOT EXISTS internal_os.payables (
    id BIGSERIAL PRIMARY KEY,
    vendor_name TEXT NOT NULL,
    project_id BIGINT REFERENCES internal_os.projects(id) ON DELETE SET NULL,
    category_id BIGINT REFERENCES internal_os.financial_categories(id) ON DELETE SET NULL,
    description TEXT NOT NULL,
    expected_amount NUMERIC(14,2) NOT NULL CHECK (expected_amount >= 0),
    paid_amount NUMERIC(14,2) NOT NULL DEFAULT 0.00 CHECK (paid_amount >= 0),
    currency TEXT NOT NULL DEFAULT 'BRL',
    due_date DATE NOT NULL,
    status TEXT NOT NULL DEFAULT 'planned' CHECK (status IN ('planned', 'partial', 'paid', 'overdue', 'cancelled')),
    created_by INTEGER,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE TABLE IF NOT EXISTS internal_os.financial_transactions (
    id BIGSERIAL PRIMARY KEY,
    account_id BIGINT NOT NULL REFERENCES internal_os.financial_accounts(id),
    category_id BIGINT REFERENCES internal_os.financial_categories(id) ON DELETE SET NULL,
    receivable_id BIGINT REFERENCES internal_os.receivables(id) ON DELETE SET NULL,
    payable_id BIGINT REFERENCES internal_os.payables(id) ON DELETE SET NULL,
    direction TEXT NOT NULL CHECK (direction IN ('inflow', 'outflow')),
    kind TEXT NOT NULL DEFAULT 'settlement' CHECK (kind IN ('settlement', 'reversal', 'manual')),
    amount NUMERIC(14,2) NOT NULL CHECK (amount > 0),
    currency TEXT NOT NULL DEFAULT 'BRL',
    occurred_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    description TEXT NOT NULL,
    reconciled BOOLEAN NOT NULL DEFAULT FALSE,
    reversed_transaction_id BIGINT REFERENCES internal_os.financial_transactions(id),
    created_by INTEGER,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE TABLE IF NOT EXISTS internal_os.notifications (
    id BIGSERIAL PRIMARY KEY,
    dedup_key TEXT UNIQUE,
    kind TEXT NOT NULL,
    title TEXT NOT NULL,
    message TEXT NOT NULL,
    entity_type TEXT,
    entity_id TEXT,
    target_route TEXT,
    is_read BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `ALTER TABLE internal_os.receivables ALTER COLUMN company_id DROP NOT NULL`,
  `ALTER TABLE internal_os.receivables ADD COLUMN IF NOT EXISTS entry_type TEXT NOT NULL DEFAULT 'revenue'`,
  `ALTER TABLE internal_os.receivables ADD COLUMN IF NOT EXISTS is_recurring BOOLEAN NOT NULL DEFAULT FALSE`,
  `ALTER TABLE internal_os.receivables ADD COLUMN IF NOT EXISTS recurrence_interval TEXT`,
  `ALTER TABLE internal_os.payables ADD COLUMN IF NOT EXISTS entry_type TEXT NOT NULL DEFAULT 'operational_cost'`,
  `ALTER TABLE internal_os.payables ADD COLUMN IF NOT EXISTS is_recurring BOOLEAN NOT NULL DEFAULT FALSE`,
  `ALTER TABLE internal_os.payables ADD COLUMN IF NOT EXISTS recurrence_interval TEXT`,
  `CREATE TABLE IF NOT EXISTS internal_os.finance_budgets (
    id BIGSERIAL PRIMARY KEY,
    category_name TEXT NOT NULL,
    month_key TEXT NOT NULL,
    budget_amount NUMERIC(14,2) NOT NULL DEFAULT 0.00 CHECK (budget_amount >= 0),
    notes TEXT NOT NULL DEFAULT '',
    created_by INTEGER,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (category_name, month_key)
  )`,
  `CREATE TABLE IF NOT EXISTS internal_os.client_reports (
    id BIGSERIAL PRIMARY KEY,
    company_id BIGINT NOT NULL REFERENCES internal_os.companies(id) ON DELETE CASCADE,
    project_id BIGINT REFERENCES internal_os.projects(id) ON DELETE SET NULL,
    report_type TEXT NOT NULL DEFAULT 'weekly' CHECK (report_type IN ('weekly', 'biweekly', 'monthly', 'executive', 'incident')),
    health_status TEXT NOT NULL DEFAULT 'on_track' CHECK (health_status IN ('on_track', 'attention', 'critical')),
    period_label TEXT NOT NULL DEFAULT '',
    title TEXT NOT NULL,
    summary TEXT NOT NULL,
    highlights TEXT NOT NULL DEFAULT '',
    risks TEXT NOT NULL DEFAULT '',
    next_steps TEXT NOT NULL DEFAULT '',
    author_user_id INTEGER,
    author_email TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE INDEX IF NOT EXISTS idx_internal_os_client_reports_company ON internal_os.client_reports (company_id, created_at DESC)`,
  `CREATE TABLE IF NOT EXISTS internal_os.client_decisions (
    id BIGSERIAL PRIMARY KEY,
    company_id BIGINT NOT NULL REFERENCES internal_os.companies(id) ON DELETE CASCADE,
    project_id BIGINT REFERENCES internal_os.projects(id) ON DELETE SET NULL,
    category TEXT NOT NULL DEFAULT 'architecture' CHECK (category IN ('architecture', 'scope', 'commercial', 'timeline', 'product', 'operations')),
    status TEXT NOT NULL DEFAULT 'approved' CHECK (status IN ('proposed', 'approved', 'superseded', 'cancelled')),
    title TEXT NOT NULL,
    context TEXT NOT NULL DEFAULT '',
    decision_text TEXT NOT NULL,
    impact TEXT NOT NULL DEFAULT '',
    decided_by TEXT NOT NULL DEFAULT '',
    decided_at DATE NOT NULL DEFAULT CURRENT_DATE,
    created_by_email TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE INDEX IF NOT EXISTS idx_internal_os_client_decisions_company ON internal_os.client_decisions (company_id, decided_at DESC, id DESC)`,
];

export async function ensureInternalOsSchema(sql: InternalSqlRunner): Promise<void> {
  if (internalSchemaVerified) return;
  if (inFlightInternalSchema) return inFlightInternalSchema;

  inFlightInternalSchema = (async () => {
    const check = await sql.query(
      `SELECT EXISTS (
         SELECT 1 FROM information_schema.tables
         WHERE table_schema = 'internal_os' AND table_name = 'client_decisions'
       ) AS ready`
    );
    if (!check[0]?.ready) {
      for (const stmt of INTERNAL_OS_DDL_STATEMENTS) {
        await sql.query(stmt);
      }
    }
    internalSchemaVerified = true;
  })().finally(() => {
    inFlightInternalSchema = null;
  });

  return inFlightInternalSchema;
}
