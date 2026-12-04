CREATE TABLE IF NOT EXISTS internal_os.meetings (
  id BIGSERIAL PRIMARY KEY,
  title TEXT NOT NULL,
  scheduled_at TIMESTAMPTZ NOT NULL,
  timezone TEXT NOT NULL DEFAULT 'America/Sao_Paulo',
  location_or_link TEXT,
  participants TEXT[] NOT NULL DEFAULT '{}',
  agenda TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  decisions TEXT NOT NULL DEFAULT '',
  company_id BIGINT REFERENCES internal_os.companies(id) ON DELETE SET NULL,
  contact_id BIGINT REFERENCES internal_os.contacts(id) ON DELETE SET NULL,
  opportunity_id BIGINT REFERENCES internal_os.opportunities(id) ON DELETE SET NULL,
  project_id BIGINT REFERENCES internal_os.projects(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'scheduled'
    CHECK (status IN ('scheduled', 'completed', 'cancelled')),
  created_by INTEGER,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS internal_os.meeting_followups (
  id BIGSERIAL PRIMARY KEY,
  meeting_id BIGINT NOT NULL REFERENCES internal_os.meetings(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  assignee_user_id INTEGER,
  due_date DATE,
  converted_task_id BIGINT REFERENCES internal_os.tasks(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
