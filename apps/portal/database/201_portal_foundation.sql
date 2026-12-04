CREATE SCHEMA IF NOT EXISTS client_portal;

CREATE TABLE IF NOT EXISTS client_portal.users (
  id BIGSERIAL PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '',
  job_title TEXT NOT NULL DEFAULT '',
  session_version INTEGER NOT NULL DEFAULT 1,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  last_login_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS client_portal.memberships (
  id BIGSERIAL PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES client_portal.users(id) ON DELETE CASCADE,
  company_id BIGINT NOT NULL REFERENCES internal_os.companies(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('client_owner', 'client_member', 'client_viewer')),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended', 'revoked')),
  invited_by_user_id INTEGER,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, company_id)
);

CREATE INDEX IF NOT EXISTS idx_portal_memberships_company
  ON client_portal.memberships (company_id, status);

CREATE TABLE IF NOT EXISTS client_portal.invitations (
  id BIGSERIAL PRIMARY KEY,
  company_id BIGINT NOT NULL REFERENCES internal_os.companies(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  full_name TEXT NOT NULL DEFAULT '',
  role TEXT NOT NULL CHECK (role IN ('client_owner', 'client_member', 'client_viewer')),
  project_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  token_hash TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'revoked', 'expired')),
  invited_by_user_id INTEGER,
  invited_by_email TEXT,
  expires_at TIMESTAMPTZ NOT NULL,
  used_at TIMESTAMPTZ,
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_portal_invitations_company_email
  ON client_portal.invitations (company_id, email, status);

CREATE TABLE IF NOT EXISTS client_portal.magic_links (
  id BIGSERIAL PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES client_portal.users(id) ON DELETE CASCADE,
  company_id BIGINT NOT NULL REFERENCES internal_os.companies(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  used_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS client_portal.refresh_tokens (
  id BIGSERIAL PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES client_portal.users(id) ON DELETE CASCADE,
  company_id BIGINT NOT NULL REFERENCES internal_os.companies(id) ON DELETE CASCADE,
  family_id TEXT NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ,
  replaced_by_hash TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_portal_refresh_family
  ON client_portal.refresh_tokens (family_id, revoked_at);

CREATE TABLE IF NOT EXISTS client_portal.audit_logs (
  id BIGSERIAL PRIMARY KEY,
  company_id BIGINT REFERENCES internal_os.companies(id) ON DELETE SET NULL,
  actor_type TEXT NOT NULL CHECK (actor_type IN ('portal_user', 'console_user', 'system')),
  actor_id BIGINT,
  actor_email TEXT,
  entity_type TEXT NOT NULL,
  entity_id TEXT,
  action TEXT NOT NULL,
  summary JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_portal_audit_company_created
  ON client_portal.audit_logs (company_id, created_at DESC);
