ALTER TABLE seo_intelligence.seo_properties
  ADD COLUMN IF NOT EXISTS verification_token TEXT;

ALTER TABLE seo_intelligence.seo_crawl_runs
  ADD COLUMN IF NOT EXISTS worker_heartbeat_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS dispatch_status TEXT NOT NULL DEFAULT 'pending',
  ADD COLUMN IF NOT EXISTS dispatch_error TEXT;

ALTER TABLE seo_intelligence.seo_crawl_runs
  DROP CONSTRAINT IF EXISTS seo_crawl_runs_status_check;

ALTER TABLE seo_intelligence.seo_crawl_runs
  ADD CONSTRAINT seo_crawl_runs_status_check
  CHECK (status IN ('queued', 'running', 'paused', 'completed', 'completed_with_errors', 'failed', 'cancelled'));

DROP INDEX IF EXISTS seo_intelligence.uq_seo_active_crawl_per_property;
CREATE UNIQUE INDEX IF NOT EXISTS uq_seo_active_crawl_per_property
  ON seo_intelligence.seo_crawl_runs (property_id)
  WHERE status IN ('queued', 'running', 'paused');

ALTER TABLE seo_intelligence.seo_recommendations
  ADD COLUMN IF NOT EXISTS crawl_run_id BIGINT REFERENCES seo_intelligence.seo_crawl_runs(id) ON DELETE CASCADE;

CREATE INDEX IF NOT EXISTS idx_seo_recommendations_run
  ON seo_intelligence.seo_recommendations (crawl_run_id, priority_score DESC);

ALTER TABLE seo_intelligence.seo_tasks
  ADD COLUMN IF NOT EXISTS task_scope TEXT NOT NULL DEFAULT 'url_backed'
  CHECK (task_scope IN ('url_backed', 'global'));

ALTER TABLE seo_intelligence.seo_tasks
  DROP CONSTRAINT IF EXISTS seo_tasks_status_check;

ALTER TABLE seo_intelligence.seo_tasks
  ADD CONSTRAINT seo_tasks_status_check
  CHECK (status IN ('detected', 'triaged', 'planned', 'in_progress', 'fixed', 'verified', 'reopened'));

CREATE TABLE IF NOT EXISTS seo_intelligence.seo_page_links (
  id BIGSERIAL PRIMARY KEY,
  crawl_run_id BIGINT NOT NULL REFERENCES seo_intelligence.seo_crawl_runs(id) ON DELETE CASCADE,
  source_page_id BIGINT NOT NULL REFERENCES seo_intelligence.seo_pages(id) ON DELETE CASCADE,
  target_url TEXT NOT NULL,
  link_type TEXT NOT NULL CHECK (link_type IN ('internal', 'external')),
  rel TEXT,
  target_http_status INTEGER,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_seo_page_links_run_target
  ON seo_intelligence.seo_page_links (crawl_run_id, link_type, target_url);

CREATE TABLE IF NOT EXISTS seo_intelligence.seo_sitemap_entries (
  id BIGSERIAL PRIMARY KEY,
  crawl_run_id BIGINT NOT NULL REFERENCES seo_intelligence.seo_crawl_runs(id) ON DELETE CASCADE,
  sitemap_url TEXT NOT NULL,
  loc_url TEXT NOT NULL,
  lastmod TEXT,
  http_status INTEGER,
  is_blocked_by_robots BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (crawl_run_id, loc_url)
);

CREATE TABLE IF NOT EXISTS seo_intelligence.seo_robots_snapshots (
  id BIGSERIAL PRIMARY KEY,
  crawl_run_id BIGINT NOT NULL UNIQUE REFERENCES seo_intelligence.seo_crawl_runs(id) ON DELETE CASCADE,
  robots_url TEXT NOT NULL,
  http_status INTEGER NOT NULL,
  raw_body TEXT NOT NULL DEFAULT '',
  parsed_rules_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  sitemaps_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  collected_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
