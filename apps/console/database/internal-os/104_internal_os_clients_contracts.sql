CREATE TABLE IF NOT EXISTS internal_os.contracts (
  id BIGSERIAL PRIMARY KEY,
  company_id BIGINT NOT NULL REFERENCES internal_os.companies(id),
  opportunity_id BIGINT UNIQUE REFERENCES internal_os.opportunities(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  scope_summary TEXT NOT NULL DEFAULT '',
  contract_value NUMERIC(14,2) NOT NULL DEFAULT 0.00,
  currency TEXT NOT NULL DEFAULT 'BRL',
  status TEXT NOT NULL DEFAULT 'active'
    CHECK (status IN ('draft', 'active', 'completed', 'cancelled')),
  start_date DATE,
  end_date DATE,
  created_by INTEGER,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
