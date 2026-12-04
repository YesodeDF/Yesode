CREATE TABLE IF NOT EXISTS internal_os.projects (
  id BIGSERIAL PRIMARY KEY,
  company_id BIGINT NOT NULL REFERENCES internal_os.companies(id),
  opportunity_id BIGINT REFERENCES internal_os.opportunities(id) ON DELETE SET NULL,
  contract_id BIGINT REFERENCES internal_os.contracts(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  scope_summary TEXT NOT NULL DEFAULT '',
  owner_user_id INTEGER,
  status TEXT NOT NULL DEFAULT 'planned'
    CHECK (status IN ('planned', 'active', 'on_hold', 'at_risk', 'completed', 'cancelled')),
  priority TEXT NOT NULL DEFAULT 'medium'
    CHECK (priority IN ('low', 'medium', 'high', 'critical')),
  start_date DATE,
  target_end_date DATE,
  created_by INTEGER,
  updated_by INTEGER,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_internal_os_projects_status
  ON internal_os.projects (status, target_end_date);

CREATE TABLE IF NOT EXISTS internal_os.milestones (
  id BIGSERIAL PRIMARY KEY,
  project_id BIGINT NOT NULL REFERENCES internal_os.projects(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  due_date DATE,
  completed_at TIMESTAMPTZ,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'in_progress', 'completed', 'delayed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS internal_os.tasks (
  id BIGSERIAL PRIMARY KEY,
  project_id BIGINT REFERENCES internal_os.projects(id) ON DELETE CASCADE,
  milestone_id BIGINT REFERENCES internal_os.milestones(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  assignee_user_id INTEGER,
  priority TEXT NOT NULL DEFAULT 'medium'
    CHECK (priority IN ('low', 'medium', 'high', 'critical')),
  status TEXT NOT NULL DEFAULT 'todo'
    CHECK (status IN ('backlog', 'todo', 'in_progress', 'blocked', 'review', 'done', 'cancelled')),
  due_date DATE,
  blocked_reason TEXT,
  created_by INTEGER,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_internal_os_tasks_due
  ON internal_os.tasks (status, due_date);

CREATE TABLE IF NOT EXISTS internal_os.project_updates (
  id BIGSERIAL PRIMARY KEY,
  project_id BIGINT NOT NULL REFERENCES internal_os.projects(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('status', 'blocker', 'scope_change')),
  summary TEXT NOT NULL,
  actor_user_id INTEGER,
  actor_email TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
