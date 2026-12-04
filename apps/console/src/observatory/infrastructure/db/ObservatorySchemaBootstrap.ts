import { neon } from '@neondatabase/serverless';
import type { ITelemetryBufferPort } from '../../domain/ObservatoryPorts.ts';
import { SERVICE_SLUGS } from '../../domain/entities/ObservatoryTypes.ts';

const SERVICE_SLUGS_SQL = SERVICE_SLUGS.map((slug) => `'${slug}'`).join(', ');
const SCHEMA_CACHE_KEY = 'schema_v7_ready';
let schemaVerifiedInMemory = false;
let inFlightSchemaPromise: Promise<void> | null = null;

export type SqlQueryRunner = {
  query: (sql: string, params?: unknown[]) => Promise<Array<Record<string, unknown>>>;
};

export function resetSchemaCacheForTests(): void {
  schemaVerifiedInMemory = false;
  inFlightSchemaPromise = null;
}

const MIGRATION_006_ADMIN_TOTP_STATEMENTS: string[] = [
  `ALTER TABLE public.observatory_admin_users
   ADD COLUMN IF NOT EXISTS totp_secret_encrypted TEXT`,
  `ALTER TABLE public.observatory_admin_users
   ADD COLUMN IF NOT EXISTS totp_enabled BOOLEAN NOT NULL DEFAULT FALSE`,
];

const MIGRATION_004_YESODE_LABS_STATEMENTS: string[] = [
  `DO $$
DECLARE
  con_name TEXT;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext('observatory_004_yesode_labs'));

  SELECT c.conname INTO con_name
  FROM pg_constraint c
  JOIN pg_class t ON c.conrelid = t.oid
  JOIN pg_namespace n ON t.relnamespace = n.oid
  WHERE n.nspname = 'public'
    AND t.relname = 'observatory_services'
    AND c.contype = 'c'
    AND pg_get_constraintdef(c.oid) LIKE '%slug%'
  LIMIT 1;

  IF con_name IS NOT NULL THEN
    EXECUTE format('ALTER TABLE public.observatory_services DROP CONSTRAINT %I', con_name);
  END IF;

  BEGIN
    ALTER TABLE public.observatory_services
      ADD CONSTRAINT observatory_services_slug_check
      CHECK (slug IN (${SERVICE_SLUGS_SQL}));
  EXCEPTION
    WHEN duplicate_object THEN NULL;
  END;
END $$`,
  `INSERT INTO public.observatory_services (
    slug, display_name, base_url, health_url, has_remote_db, has_cloud_storage, is_enabled
  )
  VALUES (
    'yesode-labs', 'Yesode Labs', 'https://labs.yesode.com', 'https://labs.yesode.com/api/health', FALSE, FALSE, FALSE
  )
  ON CONFLICT (slug) DO NOTHING`,
];

const MIGRATION_005_YESODE_CONSOLE_STATEMENTS: string[] = [
  `DO $$
  DECLARE
    constraint_name TEXT;
  BEGIN
    SELECT c.conname INTO constraint_name
    FROM pg_constraint c
    JOIN pg_class t ON c.conrelid = t.oid
    JOIN pg_namespace n ON t.relnamespace = n.oid
    WHERE n.nspname = 'public'
      AND t.relname = 'observatory_services'
      AND c.contype = 'c'
      AND pg_get_constraintdef(c.oid) LIKE '%slug%'
    LIMIT 1;

    IF constraint_name IS NOT NULL THEN
      EXECUTE format('ALTER TABLE public.observatory_services DROP CONSTRAINT %I', constraint_name);
    END IF;
  END $$`,
  `ALTER TABLE public.observatory_services
   ADD CONSTRAINT observatory_services_slug_check
   CHECK (slug IN (${SERVICE_SLUGS_SQL}))`,
  `INSERT INTO public.observatory_services (
    slug, display_name, base_url, health_url, has_remote_db, has_cloud_storage, is_enabled
  )
  VALUES
    ('yesode-console', 'Yesode Console', 'https://console.yesode.com', 'https://console.yesode.com/api/health', FALSE, FALSE, FALSE),
    ('yesode-portal', 'Yesode Portal', 'https://portal.yesode.com', 'https://portal.yesode.com/api/health', TRUE, TRUE, FALSE)
  ON CONFLICT (slug) DO NOTHING`,
];

const OBSERVATORY_DDL_STATEMENTS: string[] = [
  `CREATE TABLE IF NOT EXISTS observatory_services (
    slug TEXT PRIMARY KEY CHECK (slug IN (${SERVICE_SLUGS_SQL})),
    display_name TEXT NOT NULL,
    base_url TEXT NOT NULL,
    health_url TEXT NOT NULL,
    has_remote_db BOOLEAN NOT NULL DEFAULT FALSE,
    has_cloud_storage BOOLEAN NOT NULL DEFAULT FALSE,
    current_status TEXT NOT NULL DEFAULT 'unknown'
      CHECK (current_status IN ('unknown', 'online', 'degraded', 'offline', 'maintenance')),
    consecutive_failures INTEGER NOT NULL DEFAULT 0,
    last_http_latency_ms INTEGER,
    last_db_latency_ms INTEGER,
    last_release_version TEXT,
    last_operating_mode TEXT,
    last_checked_at TIMESTAMPTZ,
    is_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE TABLE IF NOT EXISTS observatory_health_checks (
    id BIGSERIAL PRIMARY KEY,
    service_slug TEXT NOT NULL REFERENCES observatory_services(slug) ON DELETE CASCADE,
    trigger_type TEXT NOT NULL CHECK (trigger_type IN ('scheduled', 'manual')),
    overall_status TEXT NOT NULL CHECK (overall_status IN ('online', 'degraded', 'offline', 'maintenance')),
    http_status INTEGER,
    http_latency_ms INTEGER,
    db_status TEXT NOT NULL CHECK (db_status IN ('ok', 'degraded', 'error', 'not_applicable')),
    db_latency_ms INTEGER,
    storage_status TEXT NOT NULL CHECK (storage_status IN ('ok', 'degraded', 'error', 'not_applicable')),
    operating_mode TEXT,
    release_version TEXT,
    failure_reason TEXT,
    checked_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE INDEX IF NOT EXISTS idx_health_checks_service_time ON observatory_health_checks (service_slug, checked_at DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_health_checks_checked_at ON observatory_health_checks (checked_at)`,
  `CREATE TABLE IF NOT EXISTS observatory_scheduler_runs (
    id BIGSERIAL PRIMARY KEY,
    scheduler_source TEXT NOT NULL CHECK (scheduler_source IN ('github_actions', 'vercel_daily_cron', 'manual_admin')),
    expected_at TIMESTAMPTZ NOT NULL,
    started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    finished_at TIMESTAMPTZ,
    duration_ms INTEGER,
    run_status TEXT NOT NULL CHECK (run_status IN ('running', 'success', 'partial_failure', 'failed')),
    services_checked INTEGER NOT NULL DEFAULT 0,
    failures_detected INTEGER NOT NULL DEFAULT 0,
    error_summary TEXT
  )`,
  `CREATE INDEX IF NOT EXISTS idx_scheduler_runs_started ON observatory_scheduler_runs (started_at DESC)`,
  `CREATE TABLE IF NOT EXISTS observatory_visits (
    id BIGSERIAL PRIMARY KEY,
    service_slug TEXT NOT NULL REFERENCES observatory_services(slug) ON DELETE CASCADE,
    visitor_day_hmac CHAR(64) NOT NULL,
    route_path TEXT NOT NULL,
    referrer_domain TEXT,
    utm_source TEXT,
    utm_medium TEXT,
    utm_campaign TEXT,
    qr_code_ref TEXT,
    device_category TEXT NOT NULL CHECK (device_category IN ('mobile', 'tablet', 'desktop')),
    country_code CHAR(2),
    visited_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE INDEX IF NOT EXISTS idx_visits_service_time ON observatory_visits (service_slug, visited_at DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_visits_visited_at ON observatory_visits (visited_at)`,
  `CREATE TABLE IF NOT EXISTS observatory_daily_rollups (
    service_slug TEXT NOT NULL REFERENCES observatory_services(slug) ON DELETE CASCADE,
    rollup_date DATE NOT NULL,
    unique_visitors INTEGER NOT NULL DEFAULT 0,
    pageviews INTEGER,
    engaged_interest_count INTEGER NOT NULL DEFAULT 0,
    mobile_pageviews INTEGER,
    tablet_pageviews INTEGER,
    desktop_pageviews INTEGER,
    top_routes JSONB NOT NULL DEFAULT '[]'::jsonb,
    top_sources JSONB NOT NULL DEFAULT '[]'::jsonb,
    top_campaigns JSONB NOT NULL DEFAULT '[]'::jsonb,
    health_checks_total INTEGER NOT NULL DEFAULT 0,
    health_checks_ok INTEGER NOT NULL DEFAULT 0,
    avg_http_latency_ms INTEGER,
    avg_db_latency_ms INTEGER,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (service_slug, rollup_date)
  )`,
  `CREATE TABLE IF NOT EXISTS observatory_error_groups (
    id BIGSERIAL PRIMARY KEY,
    fingerprint CHAR(64) NOT NULL UNIQUE,
    service_slug TEXT NOT NULL REFERENCES observatory_services(slug) ON DELETE CASCADE,
    origin_channel TEXT NOT NULL CHECK (origin_channel IN ('browser', 'server')),
    severity TEXT NOT NULL CHECK (severity IN ('info', 'warning', 'error', 'critical')),
    error_name TEXT NOT NULL,
    normalized_message TEXT NOT NULL,
    primary_route TEXT,
    investigation_status TEXT NOT NULL DEFAULT 'open'
      CHECK (investigation_status IN ('open', 'investigating', 'resolved', 'ignored')),
    occurrences_count BIGINT NOT NULL DEFAULT 1,
    first_release_version TEXT,
    last_release_version TEXT,
    first_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    resolved_at TIMESTAMPTZ
  )`,
  `CREATE INDEX IF NOT EXISTS idx_error_groups_service_status ON observatory_error_groups (service_slug, investigation_status, last_seen_at DESC)`,
  `CREATE TABLE IF NOT EXISTS observatory_error_occurrences (
    id BIGSERIAL PRIMARY KEY,
    group_id BIGINT NOT NULL REFERENCES observatory_error_groups(id) ON DELETE CASCADE,
    service_slug TEXT NOT NULL REFERENCES observatory_services(slug) ON DELETE CASCADE,
    environment TEXT NOT NULL CHECK (environment IN ('production', 'preview', 'development')),
    origin_channel TEXT NOT NULL CHECK (origin_channel IN ('browser', 'server')),
    severity TEXT NOT NULL CHECK (severity IN ('info', 'warning', 'error', 'critical')),
    route_path TEXT,
    sanitized_message TEXT NOT NULL,
    sanitized_stack TEXT,
    browser_agent_summary TEXT,
    release_version TEXT,
    diagnostic_meta JSONB NOT NULL DEFAULT '{}'::jsonb,
    occurred_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE INDEX IF NOT EXISTS idx_error_occurrences_group_time ON observatory_error_occurrences (group_id, occurred_at DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_error_occurrences_time ON observatory_error_occurrences (occurred_at)`,
  `CREATE TABLE IF NOT EXISTS observatory_incidents (
    id BIGSERIAL PRIMARY KEY,
    dedup_key TEXT NOT NULL,
    service_slug TEXT NOT NULL REFERENCES observatory_services(slug) ON DELETE CASCADE,
    incident_kind TEXT NOT NULL CHECK (incident_kind IN (
      'service_unavailable', 'database_failure', 'storage_failure',
      'high_latency', 'critical_server_error', 'scheduler_inactive'
    )),
    severity TEXT NOT NULL CHECK (severity IN ('warning', 'critical')),
    status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'acknowledged', 'resolved')),
    title TEXT NOT NULL,
    identified_cause TEXT NOT NULL,
    related_error_group_id BIGINT REFERENCES observatory_error_groups(id) ON DELETE SET NULL,
    opened_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    last_confirmed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    resolved_at TIMESTAMPTZ,
    duration_seconds INTEGER,
    cooldown_until TIMESTAMPTZ,
    notifications_count INTEGER NOT NULL DEFAULT 0
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS uidx_open_incident_dedup ON observatory_incidents (dedup_key) WHERE status IN ('open', 'acknowledged')`,
  `CREATE INDEX IF NOT EXISTS idx_incidents_status_opened ON observatory_incidents (status, opened_at DESC)`,
  `CREATE TABLE IF NOT EXISTS observatory_notification_log (
    id BIGSERIAL PRIMARY KEY,
    incident_id BIGINT REFERENCES observatory_incidents(id) ON DELETE SET NULL,
    notification_type TEXT NOT NULL CHECK (notification_type IN (
      'incident_alert', 'incident_recovered', 'scheduler_alert', 'weekly_report', 'manual_test'
    )),
    sender_email TEXT NOT NULL,
    recipient_email TEXT NOT NULL,
    subject TEXT NOT NULL,
    reason TEXT NOT NULL,
    delivery_status TEXT NOT NULL CHECK (delivery_status IN (
      'sent', 'failed_provider', 'suppressed_cooldown', 'suppressed_daily_budget'
    )),
    provider_message_id TEXT,
    provider_error TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE INDEX IF NOT EXISTS idx_notification_log_created ON observatory_notification_log (created_at DESC)`,
  `CREATE TABLE IF NOT EXISTS observatory_settings (
    id TEXT PRIMARY KEY DEFAULT 'global' CHECK (id = 'global'),
    alert_recipients TEXT[] NOT NULL DEFAULT ARRAY['filipe.nogueira@yesode.com'],
    cooldown_minutes INTEGER NOT NULL DEFAULT 60 CHECK (cooldown_minutes BETWEEN 5 AND 1440),
    daily_email_budget INTEGER NOT NULL DEFAULT 25 CHECK (daily_email_budget BETWEEN 1 AND 80),
    http_latency_warn_ms INTEGER NOT NULL DEFAULT 1500,
    http_latency_crit_ms INTEGER NOT NULL DEFAULT 4000,
    db_latency_warn_ms INTEGER NOT NULL DEFAULT 800,
    db_latency_crit_ms INTEGER NOT NULL DEFAULT 2500,
    scheduler_stale_minutes INTEGER NOT NULL DEFAULT 70,
    raw_retention_days INTEGER NOT NULL DEFAULT 30 CHECK (raw_retention_days BETWEEN 7 AND 90),
    weekly_report_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE TABLE IF NOT EXISTS observatory_security_guards (
    guard_key TEXT PRIMARY KEY,
    guard_kind TEXT NOT NULL CHECK (guard_kind IN ('rate_limit', 'hmac_nonce', 'admin_login_lock')),
    counter INTEGER NOT NULL DEFAULT 1,
    expires_at TIMESTAMPTZ NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_security_guards_expires ON observatory_security_guards (expires_at)`,
  `INSERT INTO observatory_services (slug, display_name, base_url, health_url, has_remote_db, has_cloud_storage, is_enabled)
   VALUES
     ('yesode', 'Yesode Institucional', 'https://yesode.com', 'https://yesode.com/api/health', TRUE, FALSE, TRUE),
     ('moven', 'Moven Oficial', 'https://moven-two.vercel.app', 'https://moven-two.vercel.app/api/health', TRUE, FALSE, TRUE),
     ('see-you', 'See You', 'https://see-you-woad.vercel.app', 'https://see-you-woad.vercel.app/api/health', TRUE, TRUE, TRUE),
     ('wedding-web', 'Wedding Web', 'https://wedding-kohl-omega.vercel.app', 'https://wedding-kohl-omega.vercel.app/api/health', FALSE, FALSE, TRUE),
     ('wedding-photos', 'Wedding Photos', 'https://wedding-kohl-omega.vercel.app/photos', 'https://wedding-kohl-omega.vercel.app/photos/api/health', FALSE, FALSE, TRUE)
   ON CONFLICT (slug) DO NOTHING`,
  `INSERT INTO observatory_settings (id, alert_recipients)
   VALUES ('global', ARRAY['filipe.nogueira@yesode.com'])
   ON CONFLICT (id) DO NOTHING`,
  `CREATE TABLE IF NOT EXISTS observatory_admin_users (
    id BIGSERIAL PRIMARY KEY,
    username TEXT NOT NULL UNIQUE,
    email TEXT NOT NULL DEFAULT 'filipe.nogueira@yesode.com',
    password_hash TEXT NOT NULL,
    session_version INTEGER NOT NULL DEFAULT 1,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    last_login_at TIMESTAMPTZ,
    password_updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE TABLE IF NOT EXISTS observatory_security_config (
    config_key TEXT PRIMARY KEY,
    secret_value TEXT NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS uidx_observatory_admin_email ON observatory_admin_users (LOWER(email))`,
  `CREATE TABLE IF NOT EXISTS observatory_refresh_tokens (
    id BIGSERIAL PRIMARY KEY,
    admin_id BIGINT NOT NULL REFERENCES observatory_admin_users(id) ON DELETE CASCADE,
    family_id TEXT NOT NULL,
    token_hash TEXT NOT NULL UNIQUE,
    expires_at TIMESTAMPTZ NOT NULL,
    rotated_at TIMESTAMPTZ,
    revoked_at TIMESTAMPTZ,
    replaced_by_hash TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    ip_hash TEXT,
    user_agent TEXT
  )`,
  `CREATE INDEX IF NOT EXISTS idx_observatory_refresh_family ON observatory_refresh_tokens (family_id)`,
  `CREATE INDEX IF NOT EXISTS idx_observatory_refresh_admin ON observatory_refresh_tokens (admin_id)`,
];

export async function ensureObservatorySchema(
  databaseUrl: string,
  buffer?: ITelemetryBufferPort,
  customSqlRunner?: SqlQueryRunner
): Promise<void> {
  if (schemaVerifiedInMemory) return;
  if (inFlightSchemaPromise) return inFlightSchemaPromise;

  inFlightSchemaPromise = (async () => {
    if (buffer && buffer.backendKind === 'upstash_redis') {
      const cachedReady = await buffer.getCachedJson<boolean>(SCHEMA_CACHE_KEY).catch(() => null);
      if (cachedReady === true) {
        schemaVerifiedInMemory = true;
        return;
      }
    }

    const sql: SqlQueryRunner = customSqlRunner || (neon(databaseUrl) as unknown as SqlQueryRunner);

    // Step 1: Check table/index existence without referencing tables directly (safe on empty DB).
    const tableCheck = await sql.query(
      `SELECT to_regclass('public.observatory_services') IS NOT NULL AS ready,
              to_regclass('public.observatory_security_guards') IS NOT NULL AS guards_ready,
              to_regclass('public.observatory_admin_users') IS NOT NULL AS admin_ready,
              to_regclass('public.observatory_security_config') IS NOT NULL AS sec_ready,
              to_regclass('public.uidx_observatory_admin_email') IS NOT NULL AS admin_email_idx_ready,
              to_regclass('public.observatory_refresh_tokens') IS NOT NULL AS refresh_ready`
    );

    const row = tableCheck[0] || {};
    const baseTablesReady = Boolean(
      row.ready &&
        row.guards_ready &&
        row.admin_ready &&
        row.sec_ready &&
        row.admin_email_idx_ready &&
        row.refresh_ready
    );

    if (baseTablesReady) {
      // Step 2: Now that observatory_services is guaranteed to exist, verify v5/v6 migration state.
      const migrationCheck = await sql.query(
        `SELECT EXISTS (SELECT 1 FROM public.observatory_services WHERE slug = 'yesode-labs') AS labs_seeded,
                EXISTS (SELECT 1 FROM public.observatory_services WHERE slug = 'yesode-console') AS console_seeded,
                COALESCE(
                  (SELECT pg_get_constraintdef(c.oid) LIKE '%yesode-labs%'
                   FROM pg_constraint c
                   JOIN pg_class t ON c.conrelid = t.oid
                   JOIN pg_namespace n ON t.relnamespace = n.oid
                   WHERE n.nspname = 'public'
                     AND t.relname = 'observatory_services'
                     AND c.contype = 'c'
                     AND pg_get_constraintdef(c.oid) LIKE '%slug%'
                   LIMIT 1),
                  FALSE
                ) AS labs_constraint_ready,
                COALESCE(
                  (SELECT pg_get_constraintdef(c.oid) LIKE '%yesode-console%'
                   FROM pg_constraint c
                   JOIN pg_class t ON c.conrelid = t.oid
                   JOIN pg_namespace n ON t.relnamespace = n.oid
                   WHERE n.nspname = 'public'
                     AND t.relname = 'observatory_services'
                     AND c.contype = 'c'
                     AND pg_get_constraintdef(c.oid) LIKE '%slug%'
                   LIMIT 1),
                  FALSE
                ) AS console_constraint_ready,
                EXISTS (
                  SELECT 1 FROM information_schema.columns
                  WHERE table_schema = 'public'
                    AND table_name = 'observatory_admin_users'
                    AND column_name = 'totp_enabled'
                ) AS totp_col_ready`
      );
      const migrationRow = migrationCheck[0] || {};
      if (!migrationRow.labs_seeded || !migrationRow.labs_constraint_ready) {
        for (const stmt of MIGRATION_004_YESODE_LABS_STATEMENTS) {
          await sql.query(stmt);
        }
      }
      if (!migrationRow.console_seeded || !migrationRow.console_constraint_ready) {
        for (const stmt of MIGRATION_005_YESODE_CONSOLE_STATEMENTS) {
          await sql.query(stmt);
        }
      }
      if (!migrationRow.totp_col_ready) {
        for (const stmt of MIGRATION_006_ADMIN_TOTP_STATEMENTS) {
          await sql.query(stmt);
        }
      }
      schemaVerifiedInMemory = true;
      if (buffer && buffer.backendKind === 'upstash_redis') {
        await buffer.setCachedJson(SCHEMA_CACHE_KEY, true, 60 * 60 * 24 * 30).catch(() => {});
      }
      return;
    }

    for (const stmt of OBSERVATORY_DDL_STATEMENTS) {
      await sql.query(stmt);
    }
    for (const stmt of MIGRATION_004_YESODE_LABS_STATEMENTS) {
      await sql.query(stmt);
    }
    for (const stmt of MIGRATION_005_YESODE_CONSOLE_STATEMENTS) {
      await sql.query(stmt);
    }
    for (const stmt of MIGRATION_006_ADMIN_TOTP_STATEMENTS) {
      await sql.query(stmt);
    }

    schemaVerifiedInMemory = true;
    if (buffer && buffer.backendKind === 'upstash_redis') {
      await buffer.setCachedJson(SCHEMA_CACHE_KEY, true, 60 * 60 * 24 * 30).catch(() => {});
    }
  })().finally(() => {
    inFlightSchemaPromise = null;
  });

  return inFlightSchemaPromise;
}
