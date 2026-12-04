CREATE TABLE IF NOT EXISTS client_portal.notification_outbox (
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
);

CREATE TABLE IF NOT EXISTS client_portal.notification_preferences (
  user_id BIGINT PRIMARY KEY REFERENCES client_portal.users(id) ON DELETE CASCADE,
  email_project_updates BOOLEAN NOT NULL DEFAULT TRUE,
  email_deliverables BOOLEAN NOT NULL DEFAULT TRUE,
  email_requests BOOLEAN NOT NULL DEFAULT TRUE,
  email_finance BOOLEAN NOT NULL DEFAULT TRUE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
