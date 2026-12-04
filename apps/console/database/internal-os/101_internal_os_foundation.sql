CREATE SCHEMA IF NOT EXISTS internal_os;

CREATE TABLE IF NOT EXISTS internal_os.roles (
  slug TEXT PRIMARY KEY CHECK (slug IN ('owner', 'admin', 'member', 'viewer')),
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT ''
);

INSERT INTO internal_os.roles (slug, name, description)
VALUES
  ('owner', 'Owner', 'Acesso total ao Internal OS, usuários, papéis e configurações críticas'),
  ('admin', 'Admin', 'Operação completa de CRM, Clientes, Projetos, Reuniões e Financeiro'),
  ('member', 'Member', 'Operação diária de CRM, Projetos e Reuniões'),
  ('viewer', 'Viewer', 'Acesso somente leitura aos módulos internos')
ON CONFLICT (slug) DO NOTHING;

CREATE TABLE IF NOT EXISTS internal_os.user_roles (
  admin_user_id INTEGER PRIMARY KEY,
  role_slug TEXT NOT NULL REFERENCES internal_os.roles(slug),
  assigned_by INTEGER,
  assigned_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS internal_os.audit_logs (
  id BIGSERIAL PRIMARY KEY,
  actor_user_id INTEGER,
  actor_email TEXT,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  action TEXT NOT NULL,
  summary JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_internal_os_audit_entity
  ON internal_os.audit_logs (entity_type, entity_id, created_at DESC);

CREATE TABLE IF NOT EXISTS internal_os.company_settings (
  id INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  company_name TEXT NOT NULL DEFAULT 'Yesode Consultoria e Serviços de Tecnologia LTDA',
  legal_name TEXT NOT NULL DEFAULT 'YESODE CONSULTORIA E SERVIÇOS DE TECNOLOGIA LTDA',
  tax_id TEXT NOT NULL DEFAULT '53.649.336/0001-38',
  default_currency TEXT NOT NULL DEFAULT 'BRL',
  timezone TEXT NOT NULL DEFAULT 'America/Sao_Paulo',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO internal_os.company_settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS internal_os.notification_preferences (
  admin_user_id INTEGER PRIMARY KEY,
  notify_new_lead BOOLEAN NOT NULL DEFAULT TRUE,
  notify_overdue_task BOOLEAN NOT NULL DEFAULT TRUE,
  notify_overdue_receivable BOOLEAN NOT NULL DEFAULT TRUE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
