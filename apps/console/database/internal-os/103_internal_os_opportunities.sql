CREATE TABLE IF NOT EXISTS internal_os.pipeline_stages (
  slug TEXT PRIMARY KEY,
  label TEXT NOT NULL,
  sort_order INTEGER NOT NULL,
  is_closed BOOLEAN NOT NULL DEFAULT FALSE,
  is_won BOOLEAN NOT NULL DEFAULT FALSE
);

INSERT INTO internal_os.pipeline_stages (slug, label, sort_order, is_closed, is_won)
VALUES
  ('new_lead', 'Novo lead', 1, FALSE, FALSE),
  ('triage', 'Triagem', 2, FALSE, FALSE),
  ('qualified', 'Qualificado', 3, FALSE, FALSE),
  ('discovery', 'Diagnóstico / Reunião', 4, FALSE, FALSE),
  ('proposal_sent', 'Proposta enviada', 5, FALSE, FALSE),
  ('negotiation', 'Negociação', 6, FALSE, FALSE),
  ('won', 'Ganho', 7, TRUE, TRUE),
  ('lost', 'Perdido', 8, TRUE, FALSE)
ON CONFLICT (slug) DO NOTHING;

CREATE TABLE IF NOT EXISTS internal_os.opportunities (
  id BIGSERIAL PRIMARY KEY,
  company_id BIGINT NOT NULL REFERENCES internal_os.companies(id),
  primary_contact_id BIGINT REFERENCES internal_os.contacts(id) ON DELETE SET NULL,
  source_lead_id BIGINT REFERENCES internal_os.leads(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  estimated_value NUMERIC(14,2) NOT NULL DEFAULT 0.00,
  currency TEXT NOT NULL DEFAULT 'BRL',
  stage_slug TEXT NOT NULL DEFAULT 'qualified' REFERENCES internal_os.pipeline_stages(slug),
  probability INTEGER CHECK (probability IS NULL OR (probability BETWEEN 0 AND 100)),
  owner_user_id INTEGER,
  next_action TEXT NOT NULL DEFAULT '',
  next_action_due_at TIMESTAMPTZ,
  expected_close_date DATE,
  loss_reason TEXT,
  won_at TIMESTAMPTZ,
  lost_at TIMESTAMPTZ,
  created_by INTEGER,
  updated_by INTEGER,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_internal_os_opps_stage
  ON internal_os.opportunities (stage_slug, updated_at DESC);

CREATE TABLE IF NOT EXISTS internal_os.opportunity_stage_history (
  id BIGSERIAL PRIMARY KEY,
  opportunity_id BIGINT NOT NULL REFERENCES internal_os.opportunities(id) ON DELETE CASCADE,
  from_stage TEXT,
  to_stage TEXT NOT NULL,
  changed_by INTEGER,
  changed_by_email TEXT,
  note TEXT,
  changed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
