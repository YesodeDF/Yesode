CREATE TABLE IF NOT EXISTS client_portal.requests (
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
);

CREATE INDEX IF NOT EXISTS idx_portal_requests_company_status
  ON client_portal.requests (company_id, external_status, updated_at DESC);

CREATE TABLE IF NOT EXISTS client_portal.request_messages (
  id BIGSERIAL PRIMARY KEY,
  request_id BIGINT NOT NULL REFERENCES client_portal.requests(id) ON DELETE CASCADE,
  company_id BIGINT NOT NULL REFERENCES internal_os.companies(id) ON DELETE CASCADE,
  author_type TEXT NOT NULL CHECK (author_type IN ('client', 'team')),
  author_email TEXT NOT NULL,
  visibility TEXT NOT NULL DEFAULT 'external' CHECK (visibility IN ('external', 'internal')),
  body TEXT NOT NULL,
  idempotency_key TEXT UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_portal_req_msgs_lookup
  ON client_portal.request_messages (request_id, visibility, created_at ASC);
