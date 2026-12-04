CREATE TABLE IF NOT EXISTS client_portal.deliverables (
  id BIGSERIAL PRIMARY KEY,
  company_id BIGINT NOT NULL REFERENCES internal_os.companies(id) ON DELETE CASCADE,
  project_id BIGINT NOT NULL REFERENCES internal_os.projects(id) ON DELETE CASCADE,
  milestone_id BIGINT REFERENCES internal_os.milestones(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  created_by_email TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_portal_deliverables_company_project
  ON client_portal.deliverables (company_id, project_id);

CREATE TABLE IF NOT EXISTS client_portal.deliverable_versions (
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
);

CREATE INDEX IF NOT EXISTS idx_portal_versions_lookup
  ON client_portal.deliverable_versions (company_id, project_id, publish_status);

CREATE TABLE IF NOT EXISTS client_portal.deliverable_downloads (
  id BIGSERIAL PRIMARY KEY,
  version_id BIGINT NOT NULL REFERENCES client_portal.deliverable_versions(id) ON DELETE CASCADE,
  company_id BIGINT NOT NULL REFERENCES internal_os.companies(id) ON DELETE CASCADE,
  user_id BIGINT REFERENCES client_portal.users(id) ON DELETE SET NULL,
  user_email TEXT,
  downloaded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
