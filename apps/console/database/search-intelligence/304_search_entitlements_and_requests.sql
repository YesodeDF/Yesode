CREATE TABLE IF NOT EXISTS client_portal.search_entitlements (
  company_id BIGINT PRIMARY KEY REFERENCES client_portal.search_access(company_id) ON DELETE CASCADE,
  plan_tier TEXT NOT NULL DEFAULT 'starter'
    CHECK (plan_tier IN ('starter', 'growth', 'enterprise')),
  max_projects INTEGER NOT NULL DEFAULT 1 CHECK (max_projects > 0 AND max_projects <= 100),
  monthly_audit_limit INTEGER NOT NULL DEFAULT 4 CHECK (monthly_audit_limit >= 0 AND monthly_audit_limit <= 500),
  max_pages_per_audit INTEGER NOT NULL DEFAULT 250 CHECK (max_pages_per_audit > 0 AND max_pages_per_audit <= 10000),
  audits_used_current_period INTEGER NOT NULL DEFAULT 0 CHECK (audits_used_current_period >= 0),
  period_started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS client_portal.search_audit_requests (
  id BIGSERIAL PRIMARY KEY,
  company_id BIGINT NOT NULL REFERENCES client_portal.search_access(company_id) ON DELETE CASCADE,
  property_id BIGINT NOT NULL REFERENCES seo_intelligence.seo_properties(id) ON DELETE CASCADE,
  requested_by_user_id BIGINT NOT NULL,
  crawl_run_id BIGINT REFERENCES seo_intelligence.seo_crawl_runs(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'requested'
    CHECK (status IN ('requested', 'queued', 'running', 'completed', 'failed', 'cancelled')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_search_active_audit_request
  ON client_portal.search_audit_requests (company_id, property_id)
  WHERE status IN ('requested', 'queued', 'running');

CREATE INDEX IF NOT EXISTS idx_search_audit_requests_company
  ON client_portal.search_audit_requests (company_id, created_at DESC);
