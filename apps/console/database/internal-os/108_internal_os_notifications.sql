CREATE TABLE IF NOT EXISTS internal_os.notifications (
  id BIGSERIAL PRIMARY KEY,
  dedup_key TEXT UNIQUE,
  kind TEXT NOT NULL,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  entity_type TEXT,
  entity_id TEXT,
  target_route TEXT,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
