CREATE TABLE IF NOT EXISTS client_portal.deliverable_reviews (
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
);

CREATE INDEX IF NOT EXISTS idx_portal_reviews_version
  ON client_portal.deliverable_reviews (version_id, created_at DESC);
