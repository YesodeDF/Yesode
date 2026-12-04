CREATE TABLE IF NOT EXISTS client_portal.project_access (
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
);

CREATE INDEX IF NOT EXISTS idx_portal_project_access_company
  ON client_portal.project_access (company_id, is_enabled);

CREATE TABLE IF NOT EXISTS client_portal.project_updates (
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
);

CREATE INDEX IF NOT EXISTS idx_portal_updates_project_status
  ON client_portal.project_updates (project_id, publish_status, published_at DESC);
