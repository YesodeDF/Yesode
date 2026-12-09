import type { PortalSqlRunner } from './PortalDb.ts';

const PORTAL_DDL_STATEMENTS: string[] = [
  `CREATE SCHEMA IF NOT EXISTS client_portal`,
  `CREATE TABLE IF NOT EXISTS client_portal.users (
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
  )`,
  `CREATE TABLE IF NOT EXISTS client_portal.memberships (
    id BIGSERIAL PRIMARY KEY,
    user_id BIGINT NOT NULL REFERENCES client_portal.users(id) ON DELETE CASCADE,
    company_id BIGINT NOT NULL REFERENCES internal_os.companies(id) ON DELETE CASCADE,
    role TEXT NOT NULL CHECK (role IN ('client_owner', 'client_member', 'client_viewer')),
    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended', 'revoked')),
    invited_by_user_id INTEGER,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (user_id, company_id)
  )`,
  `CREATE INDEX IF NOT EXISTS idx_portal_memberships_company ON client_portal.memberships (company_id, status)`,
  `CREATE TABLE IF NOT EXISTS client_portal.invitations (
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
  )`,
  `CREATE INDEX IF NOT EXISTS idx_portal_invitations_company_email ON client_portal.invitations (company_id, email, status)`,
  `CREATE TABLE IF NOT EXISTS client_portal.magic_links (
    id BIGSERIAL PRIMARY KEY,
    user_id BIGINT NOT NULL REFERENCES client_portal.users(id) ON DELETE CASCADE,
    company_id BIGINT NOT NULL REFERENCES internal_os.companies(id) ON DELETE CASCADE,
    token_hash TEXT NOT NULL UNIQUE,
    expires_at TIMESTAMPTZ NOT NULL,
    used_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE TABLE IF NOT EXISTS client_portal.refresh_tokens (
    id BIGSERIAL PRIMARY KEY,
    user_id BIGINT NOT NULL REFERENCES client_portal.users(id) ON DELETE CASCADE,
    company_id BIGINT NOT NULL REFERENCES internal_os.companies(id) ON DELETE CASCADE,
    family_id TEXT NOT NULL,
    token_hash TEXT NOT NULL UNIQUE,
    expires_at TIMESTAMPTZ NOT NULL,
    revoked_at TIMESTAMPTZ,
    replaced_by_hash TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE INDEX IF NOT EXISTS idx_portal_refresh_family ON client_portal.refresh_tokens (family_id, revoked_at)`,
  `CREATE TABLE IF NOT EXISTS client_portal.audit_logs (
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
  )`,
  `CREATE INDEX IF NOT EXISTS idx_portal_audit_company_created ON client_portal.audit_logs (company_id, created_at DESC)`,
  `CREATE TABLE IF NOT EXISTS client_portal.project_access (
    id BIGSERIAL PRIMARY KEY,
    company_id BIGINT NOT NULL REFERENCES internal_os.companies(id) ON DELETE CASCADE,
    project_id BIGINT NOT NULL REFERENCES internal_os.projects(id) ON DELETE CASCADE,
    is_enabled BOOLEAN NOT NULL DEFAULT FALSE,
    public_name TEXT NOT NULL DEFAULT '',
    public_summary TEXT NOT NULL DEFAULT '',
    external_status TEXT NOT NULL DEFAULT 'in_progress'
      CHECK (external_status IN ('planned', 'in_progress', 'waiting_for_client', 'completed', 'on_hold')),
    next_steps TEXT NOT NULL DEFAULT '',
    updated_by_email TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (project_id)
  )`,
  `CREATE INDEX IF NOT EXISTS idx_portal_project_access_company ON client_portal.project_access (company_id, is_enabled)`,
  `CREATE TABLE IF NOT EXISTS client_portal.project_updates (
    id BIGSERIAL PRIMARY KEY,
    company_id BIGINT NOT NULL REFERENCES internal_os.companies(id) ON DELETE CASCADE,
    project_id BIGINT NOT NULL REFERENCES internal_os.projects(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    body TEXT NOT NULL,
    next_steps TEXT NOT NULL DEFAULT '',
    publish_status TEXT NOT NULL DEFAULT 'draft'
      CHECK (publish_status IN ('draft', 'approved_for_client', 'published', 'withdrawn')),
    author_email TEXT,
    approved_by_email TEXT,
    approved_at TIMESTAMPTZ,
    published_by_email TEXT,
    published_at TIMESTAMPTZ,
    withdrawn_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE INDEX IF NOT EXISTS idx_portal_updates_project_status ON client_portal.project_updates (project_id, publish_status, published_at DESC)`,
  `CREATE TABLE IF NOT EXISTS client_portal.deliverables (
    id BIGSERIAL PRIMARY KEY,
    company_id BIGINT NOT NULL REFERENCES internal_os.companies(id) ON DELETE CASCADE,
    project_id BIGINT NOT NULL REFERENCES internal_os.projects(id) ON DELETE CASCADE,
    milestone_id BIGINT REFERENCES internal_os.milestones(id) ON DELETE SET NULL,
    title TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    created_by_email TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE INDEX IF NOT EXISTS idx_portal_deliverables_company_project ON client_portal.deliverables (company_id, project_id)`,
  `CREATE TABLE IF NOT EXISTS client_portal.deliverable_versions (
    id BIGSERIAL PRIMARY KEY,
    deliverable_id BIGINT NOT NULL REFERENCES client_portal.deliverables(id) ON DELETE CASCADE,
    company_id BIGINT NOT NULL REFERENCES internal_os.companies(id) ON DELETE CASCADE,
    project_id BIGINT NOT NULL REFERENCES internal_os.projects(id) ON DELETE CASCADE,
    version_number INTEGER NOT NULL,
    original_filename TEXT NOT NULL,
    storage_key TEXT NOT NULL UNIQUE,
    mime_type TEXT NOT NULL,
    size_bytes BIGINT NOT NULL CHECK (size_bytes > 0),
    checksum_sha256 TEXT NOT NULL,
    notes TEXT NOT NULL DEFAULT '',
    publish_status TEXT NOT NULL DEFAULT 'draft'
      CHECK (publish_status IN ('draft', 'approved_for_client', 'published', 'withdrawn')),
    uploaded_by_email TEXT,
    published_by_email TEXT,
    published_at TIMESTAMPTZ,
    withdrawn_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (deliverable_id, version_number)
  )`,
  `CREATE INDEX IF NOT EXISTS idx_portal_versions_lookup ON client_portal.deliverable_versions (company_id, project_id, publish_status)`,
  `CREATE TABLE IF NOT EXISTS client_portal.deliverable_downloads (
    id BIGSERIAL PRIMARY KEY,
    version_id BIGINT NOT NULL REFERENCES client_portal.deliverable_versions(id) ON DELETE CASCADE,
    company_id BIGINT NOT NULL REFERENCES internal_os.companies(id) ON DELETE CASCADE,
    user_id BIGINT REFERENCES client_portal.users(id) ON DELETE SET NULL,
    user_email TEXT,
    downloaded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE TABLE IF NOT EXISTS client_portal.deliverable_reviews (
    id BIGSERIAL PRIMARY KEY,
    version_id BIGINT NOT NULL REFERENCES client_portal.deliverable_versions(id) ON DELETE CASCADE,
    deliverable_id BIGINT NOT NULL REFERENCES client_portal.deliverables(id) ON DELETE CASCADE,
    company_id BIGINT NOT NULL REFERENCES internal_os.companies(id) ON DELETE CASCADE,
    project_id BIGINT NOT NULL REFERENCES internal_os.projects(id) ON DELETE CASCADE,
    user_id BIGINT REFERENCES client_portal.users(id) ON DELETE SET NULL,
    user_email TEXT NOT NULL,
    decision TEXT NOT NULL CHECK (decision IN ('approved', 'revision_requested', 'comment')),
    comment_text TEXT NOT NULL DEFAULT '',
    statement_text TEXT NOT NULL DEFAULT '',
    idempotency_key TEXT UNIQUE,
    internal_resolution_status TEXT NOT NULL DEFAULT 'pending'
      CHECK (internal_resolution_status IN ('pending', 'acknowledged', 'resolved')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE INDEX IF NOT EXISTS idx_portal_reviews_version ON client_portal.deliverable_reviews (version_id, created_at DESC)`,
  `CREATE TABLE IF NOT EXISTS client_portal.requests (
    id BIGSERIAL PRIMARY KEY,
    company_id BIGINT NOT NULL REFERENCES internal_os.companies(id) ON DELETE CASCADE,
    project_id BIGINT REFERENCES internal_os.projects(id) ON DELETE SET NULL,
    created_by_user_id BIGINT REFERENCES client_portal.users(id) ON DELETE SET NULL,
    created_by_email TEXT NOT NULL,
    category TEXT NOT NULL CHECK (category IN ('support', 'deliverable_question', 'scope_change', 'access', 'billing', 'other')),
    title TEXT NOT NULL,
    description TEXT NOT NULL,
    external_status TEXT NOT NULL DEFAULT 'received'
      CHECK (external_status IN ('received', 'under_review', 'waiting_for_client', 'in_progress', 'resolved', 'closed')),
    internal_priority TEXT NOT NULL DEFAULT 'medium'
      CHECK (internal_priority IN ('low', 'medium', 'high', 'critical')),
    assigned_to_user_id INTEGER,
    linked_task_id BIGINT REFERENCES internal_os.tasks(id) ON DELETE SET NULL,
    idempotency_key TEXT UNIQUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE INDEX IF NOT EXISTS idx_portal_requests_company_status ON client_portal.requests (company_id, external_status, updated_at DESC)`,
  `CREATE TABLE IF NOT EXISTS client_portal.request_messages (
    id BIGSERIAL PRIMARY KEY,
    request_id BIGINT NOT NULL REFERENCES client_portal.requests(id) ON DELETE CASCADE,
    company_id BIGINT NOT NULL REFERENCES internal_os.companies(id) ON DELETE CASCADE,
    author_type TEXT NOT NULL CHECK (author_type IN ('client', 'team')),
    author_email TEXT NOT NULL,
    visibility TEXT NOT NULL DEFAULT 'external' CHECK (visibility IN ('external', 'internal')),
    body TEXT NOT NULL,
    idempotency_key TEXT UNIQUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE INDEX IF NOT EXISTS idx_portal_req_msgs_lookup ON client_portal.request_messages (request_id, visibility, created_at ASC)`,
  `ALTER TABLE internal_os.meetings
    ADD COLUMN IF NOT EXISTS is_client_visible BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS client_summary TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE internal_os.receivables
    ADD COLUMN IF NOT EXISTS is_client_visible BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS client_notes TEXT NOT NULL DEFAULT ''`,
  `CREATE TABLE IF NOT EXISTS client_portal.notification_outbox (
    id BIGSERIAL PRIMARY KEY,
    company_id BIGINT NOT NULL REFERENCES internal_os.companies(id) ON DELETE CASCADE,
    recipient_email TEXT NOT NULL,
    event_type TEXT NOT NULL,
    subject TEXT NOT NULL,
    target_path TEXT NOT NULL DEFAULT '/',
    dedup_key TEXT NOT NULL UNIQUE,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'sent', 'failed', 'skipped')),
    attempts INTEGER NOT NULL DEFAULT 0,
    last_error TEXT,
    sent_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE TABLE IF NOT EXISTS client_portal.notification_preferences (
    user_id BIGINT PRIMARY KEY REFERENCES client_portal.users(id) ON DELETE CASCADE,
    email_project_updates BOOLEAN NOT NULL DEFAULT TRUE,
    email_deliverables BOOLEAN NOT NULL DEFAULT TRUE,
    email_requests BOOLEAN NOT NULL DEFAULT TRUE,
    email_finance BOOLEAN NOT NULL DEFAULT TRUE,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `ALTER TABLE client_portal.users
    ADD COLUMN IF NOT EXISTS password_hash TEXT,
    ADD COLUMN IF NOT EXISTS activated_at TIMESTAMPTZ`,
  `ALTER TABLE client_portal.invitations
    ADD COLUMN IF NOT EXISTS activation_code_hash TEXT UNIQUE`,
  `CREATE TABLE IF NOT EXISTS client_portal.admin_preview_tokens (
    id BIGSERIAL PRIMARY KEY,
    company_id BIGINT NOT NULL REFERENCES internal_os.companies(id) ON DELETE CASCADE,
    admin_email TEXT NOT NULL,
    token_hash TEXT NOT NULL UNIQUE,
    expires_at TIMESTAMPTZ NOT NULL,
    used_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE TABLE IF NOT EXISTS client_portal.feedback_ratings (
    id BIGSERIAL PRIMARY KEY,
    company_id BIGINT NOT NULL REFERENCES internal_os.companies(id) ON DELETE CASCADE,
    project_id BIGINT REFERENCES internal_os.projects(id) ON DELETE SET NULL,
    user_id BIGINT REFERENCES client_portal.users(id) ON DELETE SET NULL,
    author_email TEXT NOT NULL,
    category TEXT NOT NULL CHECK (category IN ('delivery', 'support', 'platform', 'general')),
    rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
    comment TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE INDEX IF NOT EXISTS idx_portal_feedback_company ON client_portal.feedback_ratings (company_id, created_at DESC)`,
  `CREATE TABLE IF NOT EXISTS client_portal.announcements (
    id BIGSERIAL PRIMARY KEY,
    company_id BIGINT REFERENCES internal_os.companies(id) ON DELETE CASCADE,
    category TEXT NOT NULL DEFAULT 'news' CHECK (category IN ('news', 'release', 'maintenance', 'milestone')),
    title TEXT NOT NULL,
    body TEXT NOT NULL,
    published_by_email TEXT NOT NULL DEFAULT '',
    published_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE INDEX IF NOT EXISTS idx_portal_announcements_company ON client_portal.announcements (company_id, published_at DESC)`,
];

const bootstrappedRunners = new WeakSet<object>();

export async function ensurePortalSchema(sql: PortalSqlRunner): Promise<void> {
  if (bootstrappedRunners.has(sql)) return;
  for (const statement of PORTAL_DDL_STATEMENTS) {
    await sql.query(statement);
  }
  bootstrappedRunners.add(sql);
}
