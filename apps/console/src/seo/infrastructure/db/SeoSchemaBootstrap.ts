import { SEO_ISSUE_CATALOG } from '@yesode/seo-core';
import type { InternalSqlRunner } from '../../../internal-os/InternalOsDb.ts';
import { GEO_NEUTRAL_PROMPTS } from '../../domain/geoPrompts.ts';

let seoSchemaVerified = false;
let inFlightSeoSchema: Promise<void> | null = null;

export function resetSeoSchemaCacheForTests(): void {
  seoSchemaVerified = false;
  inFlightSeoSchema = null;
}

export const SEO_MVP_DDL_STATEMENTS: string[] = [
  `CREATE SCHEMA IF NOT EXISTS seo_intelligence`,
  `CREATE TABLE IF NOT EXISTS seo_intelligence.seo_properties (
    id BIGSERIAL PRIMARY KEY,
    company_id UUID,
    group_key TEXT NOT NULL DEFAULT 'default',
    name TEXT NOT NULL,
    base_url TEXT NOT NULL UNIQUE,
    default_access_policy TEXT NOT NULL DEFAULT 'public'
      CHECK (default_access_policy IN ('public', 'authenticated', 'restricted')),
    default_expected_indexation TEXT NOT NULL DEFAULT 'indexable'
      CHECK (default_expected_indexation IN ('indexable', 'noindex', 'not_applicable')),
    verification_status TEXT NOT NULL DEFAULT 'pending'
      CHECK (verification_status IN ('pending', 'verified_owner', 'verified_dns', 'verified_meta')),
    crawl_config_json JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE TABLE IF NOT EXISTS seo_intelligence.seo_property_route_policies (
    id BIGSERIAL PRIMARY KEY,
    property_id BIGINT NOT NULL REFERENCES seo_intelligence.seo_properties(id) ON DELETE CASCADE,
    path_pattern TEXT NOT NULL,
    priority INTEGER NOT NULL DEFAULT 100,
    access_policy TEXT NOT NULL
      CHECK (access_policy IN ('public', 'authenticated', 'restricted')),
    expected_indexation TEXT NOT NULL
      CHECK (expected_indexation IN ('indexable', 'noindex', 'not_applicable')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (property_id, path_pattern)
  )`,
  `CREATE TABLE IF NOT EXISTS seo_intelligence.seo_integrations (
    id BIGSERIAL PRIMARY KEY,
    property_id BIGINT REFERENCES seo_intelligence.seo_properties(id) ON DELETE CASCADE,
    provider TEXT NOT NULL,
    encrypted_credentials TEXT,
    config_json JSONB NOT NULL DEFAULT '{}'::jsonb,
    monthly_budget_usd NUMERIC(10, 2) NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'disabled')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE TABLE IF NOT EXISTS seo_intelligence.seo_crawl_runs (
    id BIGSERIAL PRIMARY KEY,
    property_id BIGINT NOT NULL REFERENCES seo_intelligence.seo_properties(id) ON DELETE CASCADE,
    trigger_type TEXT NOT NULL DEFAULT 'manual' CHECK (trigger_type IN ('manual', 'scheduled', 'ci_gate')),
    mode TEXT NOT NULL DEFAULT 'http_only' CHECK (mode IN ('http_only', 'http_plus_js')),
    status TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'running', 'completed', 'failed', 'cancelled')),
    max_pages INTEGER NOT NULL DEFAULT 250,
    pages_discovered INTEGER NOT NULL DEFAULT 0,
    pages_crawled INTEGER NOT NULL DEFAULT 0,
    pages_failed INTEGER NOT NULL DEFAULT 0,
    diff_base_run_id BIGINT REFERENCES seo_intelligence.seo_crawl_runs(id) ON DELETE SET NULL,
    estimated_cost_usd NUMERIC(10, 4) NOT NULL DEFAULT 0,
    started_at TIMESTAMPTZ,
    finished_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS uq_seo_active_crawl_per_property
    ON seo_intelligence.seo_crawl_runs (property_id)
    WHERE status IN ('queued', 'running')`,
  `CREATE TABLE IF NOT EXISTS seo_intelligence.seo_crawl_frontier (
    id BIGSERIAL PRIMARY KEY,
    crawl_run_id BIGINT NOT NULL REFERENCES seo_intelligence.seo_crawl_runs(id) ON DELETE CASCADE,
    normalized_url TEXT NOT NULL,
    depth INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'pending'
      CHECK (status IN ('pending', 'processing', 'completed', 'failed', 'skipped')),
    attempt_count INTEGER NOT NULL DEFAULT 0,
    next_attempt_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    lease_owner TEXT,
    lease_expires_at TIMESTAMPTZ,
    discovered_by TEXT NOT NULL DEFAULT 'seed' CHECK (discovered_by IN ('seed', 'sitemap', 'link')),
    last_error TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (crawl_run_id, normalized_url)
  )`,
  `CREATE INDEX IF NOT EXISTS idx_seo_frontier_poll
    ON seo_intelligence.seo_crawl_frontier (crawl_run_id, status, next_attempt_at, depth, id)`,
  `CREATE TABLE IF NOT EXISTS seo_intelligence.seo_pages (
    id BIGSERIAL PRIMARY KEY,
    property_id BIGINT NOT NULL REFERENCES seo_intelligence.seo_properties(id) ON DELETE CASCADE,
    normalized_url TEXT NOT NULL,
    first_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    is_orphan BOOLEAN NOT NULL DEFAULT FALSE,
    UNIQUE (property_id, normalized_url)
  )`,
  `CREATE TABLE IF NOT EXISTS seo_intelligence.seo_page_snapshots (
    id BIGSERIAL PRIMARY KEY,
    crawl_run_id BIGINT NOT NULL REFERENCES seo_intelligence.seo_crawl_runs(id) ON DELETE CASCADE,
    page_id BIGINT NOT NULL REFERENCES seo_intelligence.seo_pages(id) ON DELETE CASCADE,
    http_status INTEGER NOT NULL,
    final_url TEXT NOT NULL,
    redirect_chain_json JSONB NOT NULL DEFAULT '[]'::jsonb,
    x_robots_tag TEXT,
    meta_robots TEXT,
    canonical_url TEXT,
    title TEXT,
    meta_description TEXT,
    h1_list_json JSONB NOT NULL DEFAULT '[]'::jsonb,
    hreflang_json JSONB NOT NULL DEFAULT '[]'::jsonb,
    jsonld_json JSONB NOT NULL DEFAULT '[]'::jsonb,
    html_word_count INTEGER NOT NULL DEFAULT 0,
    dom_word_count INTEGER,
    html_dom_diff_score NUMERIC(5, 4),
    internal_links_count INTEGER NOT NULL DEFAULT 0,
    external_links_count INTEGER NOT NULL DEFAULT 0,
    main_content_hash TEXT,
    raw_snapshot_uri TEXT,
    source TEXT NOT NULL DEFAULT 'yesode_crawler',
    collected_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (crawl_run_id, page_id)
  )`,
  `CREATE TABLE IF NOT EXISTS seo_intelligence.seo_issues (
    code TEXT PRIMARY KEY,
    category TEXT NOT NULL,
    dimension TEXT NOT NULL,
    classification TEXT NOT NULL CHECK (classification IN ('error', 'warning', 'opportunity')),
    default_severity TEXT NOT NULL CHECK (default_severity IN ('critical', 'high', 'medium', 'low')),
    title TEXT NOT NULL,
    why_it_matters TEXT NOT NULL,
    remediation_guide TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS seo_intelligence.seo_issue_occurrences (
    id BIGSERIAL PRIMARY KEY,
    crawl_run_id BIGINT NOT NULL REFERENCES seo_intelligence.seo_crawl_runs(id) ON DELETE CASCADE,
    property_id BIGINT NOT NULL REFERENCES seo_intelligence.seo_properties(id) ON DELETE CASCADE,
    page_id BIGINT REFERENCES seo_intelligence.seo_pages(id) ON DELETE CASCADE,
    issue_code TEXT NOT NULL REFERENCES seo_intelligence.seo_issues(code) ON DELETE RESTRICT,
    classification TEXT NOT NULL CHECK (classification IN ('error', 'warning', 'opportunity')),
    severity TEXT NOT NULL CHECK (severity IN ('critical', 'high', 'medium', 'low')),
    found_value TEXT,
    expected_value TEXT,
    evidence_json JSONB NOT NULL DEFAULT '{}'::jsonb,
    fingerprint TEXT NOT NULL,
    first_detected_run_id BIGINT REFERENCES seo_intelligence.seo_crawl_runs(id) ON DELETE SET NULL,
    status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'resolved', 'ignored'))
  )`,
  `CREATE INDEX IF NOT EXISTS idx_seo_occurrences_run_fp
    ON seo_intelligence.seo_issue_occurrences (crawl_run_id, fingerprint)`,
  `CREATE TABLE IF NOT EXISTS seo_intelligence.seo_recommendations (
    id BIGSERIAL PRIMARY KEY,
    property_id BIGINT NOT NULL REFERENCES seo_intelligence.seo_properties(id) ON DELETE CASCADE,
    issue_code TEXT NOT NULL REFERENCES seo_intelligence.seo_issues(code) ON DELETE RESTRICT,
    title TEXT NOT NULL,
    architectural_root_cause TEXT NOT NULL,
    proposed_fix TEXT NOT NULL,
    priority_score NUMERIC(8, 2) NOT NULL DEFAULT 0,
    impact TEXT NOT NULL CHECK (impact IN ('high', 'medium', 'low')),
    effort TEXT NOT NULL CHECK (effort IN ('S', 'M', 'L')),
    affected_urls_count INTEGER NOT NULL DEFAULT 0,
    source TEXT NOT NULL DEFAULT 'yesode_rule_engine',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE TABLE IF NOT EXISTS seo_intelligence.seo_tasks (
    id BIGSERIAL PRIMARY KEY,
    property_id BIGINT NOT NULL REFERENCES seo_intelligence.seo_properties(id) ON DELETE CASCADE,
    recommendation_id BIGINT REFERENCES seo_intelligence.seo_recommendations(id) ON DELETE SET NULL,
    title TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'detected'
      CHECK (status IN ('detected', 'triaged', 'planned', 'in_progress', 'fixed', 'verified')),
    affected_fingerprints_json JSONB NOT NULL DEFAULT '[]'::jsonb,
    affected_urls_json JSONB NOT NULL DEFAULT '[]'::jsonb,
    assignee_user_id INTEGER,
    github_issue_url TEXT,
    verified_run_id BIGINT REFERENCES seo_intelligence.seo_crawl_runs(id) ON DELETE SET NULL,
    verification_evidence_json JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE TABLE IF NOT EXISTS seo_intelligence.seo_reports (
    id BIGSERIAL PRIMARY KEY,
    property_id BIGINT NOT NULL REFERENCES seo_intelligence.seo_properties(id) ON DELETE CASCADE,
    crawl_run_id BIGINT NOT NULL REFERENCES seo_intelligence.seo_crawl_runs(id) ON DELETE CASCADE,
    diff_base_run_id BIGINT REFERENCES seo_intelligence.seo_crawl_runs(id) ON DELETE SET NULL,
    report_type TEXT NOT NULL CHECK (report_type IN ('executive', 'technical', 'diff')),
    summary_json JSONB NOT NULL DEFAULT '{}'::jsonb,
    export_uri TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `ALTER TABLE seo_intelligence.seo_properties ADD COLUMN IF NOT EXISTS verification_token TEXT`,
  `ALTER TABLE seo_intelligence.seo_crawl_runs ADD COLUMN IF NOT EXISTS worker_heartbeat_at TIMESTAMPTZ`,
  `ALTER TABLE seo_intelligence.seo_crawl_runs ADD COLUMN IF NOT EXISTS dispatch_status TEXT NOT NULL DEFAULT 'pending'`,
  `ALTER TABLE seo_intelligence.seo_crawl_runs ADD COLUMN IF NOT EXISTS dispatch_error TEXT`,
  `ALTER TABLE seo_intelligence.seo_crawl_runs DROP CONSTRAINT IF EXISTS seo_crawl_runs_status_check`,
  `ALTER TABLE seo_intelligence.seo_crawl_runs ADD CONSTRAINT seo_crawl_runs_status_check CHECK (status IN ('queued', 'running', 'paused', 'completed', 'completed_with_errors', 'failed', 'cancelled'))`,
  `DROP INDEX IF EXISTS seo_intelligence.uq_seo_active_crawl_per_property`,
  `CREATE UNIQUE INDEX IF NOT EXISTS uq_seo_active_crawl_per_property ON seo_intelligence.seo_crawl_runs (property_id) WHERE status IN ('queued', 'running', 'paused')`,
  `ALTER TABLE seo_intelligence.seo_recommendations ADD COLUMN IF NOT EXISTS crawl_run_id BIGINT REFERENCES seo_intelligence.seo_crawl_runs(id) ON DELETE CASCADE`,
  `CREATE INDEX IF NOT EXISTS idx_seo_recommendations_run ON seo_intelligence.seo_recommendations (crawl_run_id, priority_score DESC)`,
  `ALTER TABLE seo_intelligence.seo_tasks ADD COLUMN IF NOT EXISTS task_scope TEXT NOT NULL DEFAULT 'url_backed'`,
  `ALTER TABLE seo_intelligence.seo_tasks DROP CONSTRAINT IF EXISTS seo_tasks_status_check`,
  `ALTER TABLE seo_intelligence.seo_tasks ADD CONSTRAINT seo_tasks_status_check CHECK (status IN ('detected', 'triaged', 'planned', 'in_progress', 'fixed', 'verified', 'reopened'))`,
  `CREATE TABLE IF NOT EXISTS seo_intelligence.seo_page_links (
    id BIGSERIAL PRIMARY KEY,
    crawl_run_id BIGINT NOT NULL REFERENCES seo_intelligence.seo_crawl_runs(id) ON DELETE CASCADE,
    source_page_id BIGINT NOT NULL REFERENCES seo_intelligence.seo_pages(id) ON DELETE CASCADE,
    target_url TEXT NOT NULL,
    link_type TEXT NOT NULL CHECK (link_type IN ('internal', 'external')),
    rel TEXT,
    target_http_status INTEGER,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE INDEX IF NOT EXISTS idx_seo_page_links_run_target ON seo_intelligence.seo_page_links (crawl_run_id, link_type, target_url)`,
  `CREATE TABLE IF NOT EXISTS seo_intelligence.seo_sitemap_entries (
    id BIGSERIAL PRIMARY KEY,
    crawl_run_id BIGINT NOT NULL REFERENCES seo_intelligence.seo_crawl_runs(id) ON DELETE CASCADE,
    sitemap_url TEXT NOT NULL,
    loc_url TEXT NOT NULL,
    lastmod TEXT,
    http_status INTEGER,
    is_blocked_by_robots BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (crawl_run_id, loc_url)
  )`,
  `CREATE TABLE IF NOT EXISTS seo_intelligence.seo_robots_snapshots (
    id BIGSERIAL PRIMARY KEY,
    crawl_run_id BIGINT NOT NULL UNIQUE REFERENCES seo_intelligence.seo_crawl_runs(id) ON DELETE CASCADE,
    robots_url TEXT NOT NULL,
    http_status INTEGER NOT NULL,
    raw_body TEXT NOT NULL DEFAULT '',
    parsed_rules_json JSONB NOT NULL DEFAULT '{}'::jsonb,
    sitemaps_json JSONB NOT NULL DEFAULT '[]'::jsonb,
    collected_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE TABLE IF NOT EXISTS seo_intelligence.geo_visibility_checks (
    id BIGSERIAL PRIMARY KEY,
    prompt_key TEXT NOT NULL,
    prompt_text TEXT NOT NULL,
    engine TEXT NOT NULL CHECK (engine IN ('chatgpt', 'gemini', 'perplexity', 'google_ai', 'claude')),
    mentioned_yesode BOOLEAN NOT NULL DEFAULT FALSE,
    cited_domain BOOLEAN NOT NULL DEFAULT FALSE,
    brand_accurate BOOLEAN NOT NULL DEFAULT FALSE,
    competitors_cited TEXT NOT NULL DEFAULT '',
    sources_cited TEXT NOT NULL DEFAULT '',
    notes TEXT NOT NULL DEFAULT '',
    checked_by_email TEXT,
    checked_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE TABLE IF NOT EXISTS seo_intelligence.geo_prompt_definitions (
    id BIGSERIAL PRIMARY KEY,
    prompt_key TEXT NOT NULL,
    version INTEGER NOT NULL DEFAULT 1,
    category TEXT NOT NULL,
    language TEXT NOT NULL CHECK (language IN ('pt', 'en', 'es')),
    market TEXT NOT NULL DEFAULT 'BR',
    intent TEXT NOT NULL DEFAULT 'commercial',
    prompt_text TEXT NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (prompt_key, version)
  )`,
  `CREATE TABLE IF NOT EXISTS seo_intelligence.geo_benchmark_runs (
    id BIGSERIAL PRIMARY KEY,
    company_id UUID,
    property_id BIGINT NOT NULL REFERENCES seo_intelligence.seo_properties(id) ON DELETE CASCADE,
    title TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'running'
      CHECK (status IN ('draft', 'planned', 'running', 'completed', 'completed_with_errors', 'cancelled')),
    market TEXT NOT NULL DEFAULT 'BR',
    locale TEXT NOT NULL DEFAULT 'pt-BR',
    prompt_set_version INTEGER NOT NULL DEFAULT 1,
    methodology TEXT NOT NULL DEFAULT 'manual' CHECK (methodology IN ('manual', 'official_api')),
    expected_observations INTEGER NOT NULL DEFAULT 90,
    completed_observations INTEGER NOT NULL DEFAULT 0,
    started_by_email TEXT,
    started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    completed_at TIMESTAMPTZ
  )`,
  `CREATE INDEX IF NOT EXISTS idx_geo_runs_property ON seo_intelligence.geo_benchmark_runs (property_id, started_at DESC)`,
  `CREATE TABLE IF NOT EXISTS seo_intelligence.geo_observations (
    id BIGSERIAL PRIMARY KEY,
    run_id BIGINT NOT NULL REFERENCES seo_intelligence.geo_benchmark_runs(id) ON DELETE CASCADE,
    property_id BIGINT NOT NULL REFERENCES seo_intelligence.seo_properties(id) ON DELETE CASCADE,
    prompt_definition_id BIGINT NOT NULL REFERENCES seo_intelligence.geo_prompt_definitions(id),
    engine TEXT NOT NULL CHECK (engine IN ('chatgpt', 'gemini', 'perplexity', 'claude', 'google_ai')),
    engine_surface TEXT NOT NULL
      CHECK (engine_surface IN ('chatgpt', 'gemini', 'perplexity', 'claude', 'google_ai_overviews', 'google_ai_mode')),
    model_version TEXT,
    collection_status TEXT NOT NULL DEFAULT 'pending'
      CHECK (collection_status IN ('pending', 'collected', 'no_answer', 'error', 'unavailable')),
    mentioned_brand BOOLEAN NOT NULL DEFAULT FALSE,
    cited_domain BOOLEAN NOT NULL DEFAULT FALSE,
    brand_accurate BOOLEAN NOT NULL DEFAULT FALSE,
    mention_position INTEGER,
    answer_summary TEXT NOT NULL DEFAULT '',
    competitors_json JSONB NOT NULL DEFAULT '[]'::jsonb,
    collection_context_json JSONB NOT NULL DEFAULT '{}'::jsonb,
    collected_by_email TEXT,
    collected_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (run_id, prompt_definition_id, engine_surface)
  )`,
  `CREATE INDEX IF NOT EXISTS idx_geo_obs_run_surface ON seo_intelligence.geo_observations (run_id, engine_surface, prompt_definition_id)`,
  `CREATE INDEX IF NOT EXISTS idx_geo_obs_property_date ON seo_intelligence.geo_observations (property_id, collected_at DESC)`,
  `CREATE TABLE IF NOT EXISTS seo_intelligence.geo_observation_sources (
    id BIGSERIAL PRIMARY KEY,
    observation_id BIGINT NOT NULL REFERENCES seo_intelligence.geo_observations(id) ON DELETE CASCADE,
    url TEXT NOT NULL,
    domain TEXT NOT NULL,
    title TEXT NOT NULL DEFAULT '',
    position INTEGER,
    UNIQUE (observation_id, url)
  )`,
];

export async function ensureSeoSchema(sql: InternalSqlRunner): Promise<void> {
  if (seoSchemaVerified) return;
  if (inFlightSeoSchema) {
    await inFlightSeoSchema;
    return;
  }

  inFlightSeoSchema = (async () => {
    for (const stmt of SEO_MVP_DDL_STATEMENTS) {
      await sql.query(stmt);
    }
    for (const issue of SEO_ISSUE_CATALOG) {
      await sql.query(
        `INSERT INTO seo_intelligence.seo_issues
           (code, category, dimension, classification, default_severity, title, why_it_matters, remediation_guide)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         ON CONFLICT (code) DO UPDATE SET
           category = EXCLUDED.category,
           dimension = EXCLUDED.dimension,
           classification = EXCLUDED.classification,
           default_severity = EXCLUDED.default_severity,
           title = EXCLUDED.title,
           why_it_matters = EXCLUDED.why_it_matters,
           remediation_guide = EXCLUDED.remediation_guide`,
        [
          issue.code,
          issue.category,
          issue.dimension,
          issue.classification,
          issue.defaultSeverity,
          issue.title,
          issue.whyItMatters,
          issue.remediationGuide,
        ],
      );
    }
    for (const p of GEO_NEUTRAL_PROMPTS) {
      await sql.query(
        `INSERT INTO seo_intelligence.geo_prompt_definitions
           (prompt_key, version, category, language, market, intent, prompt_text, is_active)
         VALUES ($1, 1, $2, $3, $4, 'commercial', $5, TRUE)
         ON CONFLICT (prompt_key, version) DO UPDATE SET
           category = EXCLUDED.category,
           language = EXCLUDED.language,
           prompt_text = EXCLUDED.prompt_text`,
        [p.key, p.category, p.lang, p.lang === 'pt' ? 'BR' : 'GLOBAL', p.prompt],
      );
    }
    seoSchemaVerified = true;
  })();

  try {
    await inFlightSeoSchema;
  } finally {
    inFlightSeoSchema = null;
  }
}
