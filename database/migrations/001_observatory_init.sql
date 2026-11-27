-- ==============================================================================
-- YESODE OBSERVATORY · Migration 001 (11 Tabelas Oficiais)
-- Banco dedicado: Neon Postgres Free (0.25 CU fixo | Retenção 30d + Rollups)
-- ==============================================================================

-- 1. Catálogo dos 5 serviços monitorados
CREATE TABLE IF NOT EXISTS observatory_services (
  slug TEXT PRIMARY KEY CHECK (slug IN ('yesode', 'moven', 'see-you', 'wedding-web', 'wedding-photos')),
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
);

-- 2. Histórico de verificações operacionais (Retenção: 30 dias)
CREATE TABLE IF NOT EXISTS observatory_health_checks (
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
);
CREATE INDEX IF NOT EXISTS idx_health_checks_service_time ON observatory_health_checks (service_slug, checked_at DESC);
CREATE INDEX IF NOT EXISTS idx_health_checks_checked_at ON observatory_health_checks (checked_at);

-- 3. Execuções e monitoramento do próprio agendador (Retenção: 90 dias)
CREATE TABLE IF NOT EXISTS observatory_scheduler_runs (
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
);
CREATE INDEX IF NOT EXISTS idx_scheduler_runs_started ON observatory_scheduler_runs (started_at DESC);

-- 4. Eventos brutos de visitas sanitizados (Retenção: 30 dias)
CREATE TABLE IF NOT EXISTS observatory_visits (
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
);
CREATE INDEX IF NOT EXISTS idx_visits_service_time ON observatory_visits (service_slug, visited_at DESC);
CREATE INDEX IF NOT EXISTS idx_visits_visited_at ON observatory_visits (visited_at);

-- 5. Agregações diárias permanentes (Retenção: PERPÉTUA)
-- Colunas pageviews/dispositivos aceitam NULL para distinguir 0 real de indisponível no legado Moven
CREATE TABLE IF NOT EXISTS observatory_daily_rollups (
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
);

-- 6. Erros agrupados por Fingerprint
CREATE TABLE IF NOT EXISTS observatory_error_groups (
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
);
CREATE INDEX IF NOT EXISTS idx_error_groups_service_status ON observatory_error_groups (service_slug, investigation_status, last_seen_at DESC);

-- 7. Ocorrências individuais sanitizadas de erros (Retenção: 30 dias + cap de 50 por grupo)
CREATE TABLE IF NOT EXISTS observatory_error_occurrences (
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
);
CREATE INDEX IF NOT EXISTS idx_error_occurrences_group_time ON observatory_error_occurrences (group_id, occurred_at DESC);
CREATE INDEX IF NOT EXISTS idx_error_occurrences_time ON observatory_error_occurrences (occurred_at);

-- 8. Incidentes operacionais e de confiabilidade
CREATE TABLE IF NOT EXISTS observatory_incidents (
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
);
CREATE UNIQUE INDEX IF NOT EXISTS uidx_open_incident_dedup ON observatory_incidents (dedup_key) WHERE status IN ('open', 'acknowledged');
CREATE INDEX IF NOT EXISTS idx_incidents_status_opened ON observatory_incidents (status, opened_at DESC);

-- 9. Log auditável de alertas e envios Resend
CREATE TABLE IF NOT EXISTS observatory_notification_log (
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
);
CREATE INDEX IF NOT EXISTS idx_notification_log_created ON observatory_notification_log (created_at DESC);

-- 10. Configurações globais editáveis via Admin
CREATE TABLE IF NOT EXISTS observatory_settings (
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
);

-- 11. Guardas persistentes de Rate Limit e Anti-Replay HMAC (TTL curto)
CREATE TABLE IF NOT EXISTS observatory_security_guards (
  guard_key TEXT PRIMARY KEY,
  guard_kind TEXT NOT NULL CHECK (guard_kind IN ('rate_limit', 'hmac_nonce', 'admin_login_lock')),
  counter INTEGER NOT NULL DEFAULT 1,
  expires_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_security_guards_expires ON observatory_security_guards (expires_at);

-- ==============================================================================
-- SEEDS INICIAIS IDEMPOTENTES
-- ==============================================================================
INSERT INTO observatory_services (slug, display_name, base_url, health_url, has_remote_db, has_cloud_storage)
VALUES
  ('yesode', 'Yesode Institucional', 'https://yesode.com', 'https://yesode.com/api/health', TRUE, FALSE),
  ('moven', 'Moven Oficial', 'https://moven-two.vercel.app', 'https://moven-two.vercel.app/api/health', TRUE, FALSE),
  ('see-you', 'See You', 'https://see-you-woad.vercel.app', 'https://see-you-woad.vercel.app/api/health', TRUE, TRUE),
  ('wedding-web', 'Wedding Web', 'https://wedding-kohl-omega.vercel.app', 'https://wedding-kohl-omega.vercel.app/api/health', FALSE, FALSE),
  ('wedding-photos', 'Wedding Photos', 'https://wedding-kohl-omega.vercel.app/photos', 'https://wedding-kohl-omega.vercel.app/photos/api/health', FALSE, FALSE)
ON CONFLICT (slug) DO NOTHING;

INSERT INTO observatory_settings (id, alert_recipients)
VALUES ('global', ARRAY['filipe.nogueira@yesode.com'])
ON CONFLICT (id) DO NOTHING;
