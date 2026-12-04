CREATE TABLE IF NOT EXISTS internal_os.companies (
  id BIGSERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  legal_name TEXT,
  domain TEXT,
  segment TEXT,
  company_size TEXT,
  origin TEXT,
  lifecycle_stage TEXT NOT NULL DEFAULT 'lead'
    CHECK (lifecycle_stage IN ('lead', 'prospect', 'client', 'archived')),
  client_since TIMESTAMPTZ,
  account_owner_id INTEGER,
  notes TEXT NOT NULL DEFAULT '',
  created_by INTEGER,
  updated_by INTEGER,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_internal_os_companies_stage
  ON internal_os.companies (lifecycle_stage, name);

CREATE TABLE IF NOT EXISTS internal_os.contacts (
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
);

CREATE TABLE IF NOT EXISTS internal_os.leads (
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
  status TEXT NOT NULL DEFAULT 'new'
    CHECK (status IN ('new', 'reviewing', 'qualified', 'disqualified', 'nurture', 'converted')),
  email_delivery_status TEXT NOT NULL DEFAULT 'pending'
    CHECK (email_delivery_status IN ('pending', 'sent', 'failed')),
  email_delivery_error TEXT,
  company_id BIGINT REFERENCES internal_os.companies(id) ON DELETE SET NULL,
  contact_id BIGINT REFERENCES internal_os.contacts(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_internal_os_leads_status
  ON internal_os.leads (status, created_at DESC);

CREATE TABLE IF NOT EXISTS internal_os.activities (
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
);

CREATE INDEX IF NOT EXISTS idx_internal_os_activities_entity
  ON internal_os.activities (entity_type, entity_id, created_at DESC);
