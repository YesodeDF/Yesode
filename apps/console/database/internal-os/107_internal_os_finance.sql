CREATE TABLE IF NOT EXISTS internal_os.financial_accounts (
  id BIGSERIAL PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  kind TEXT NOT NULL DEFAULT 'checking' CHECK (kind IN ('checking', 'wallet', 'reserve')),
  currency TEXT NOT NULL DEFAULT 'BRL',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO internal_os.financial_accounts (name, kind, currency)
VALUES ('Conta Principal PJ', 'checking', 'BRL')
ON CONFLICT (name) DO NOTHING;

CREATE TABLE IF NOT EXISTS internal_os.financial_categories (
  id BIGSERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  direction TEXT NOT NULL CHECK (direction IN ('inflow', 'outflow')),
  UNIQUE (name, direction)
);

INSERT INTO internal_os.financial_categories (name, direction)
VALUES
  ('Projetos & Engenharia', 'inflow'),
  ('Retainer / Recorrência', 'inflow'),
  ('Infraestrutura & Cloud', 'outflow'),
  ('Ferramentas & SaaS', 'outflow'),
  ('Serviços de Terceiros', 'outflow'),
  ('Impostos & Contabilidade', 'outflow')
ON CONFLICT (name, direction) DO NOTHING;

CREATE TABLE IF NOT EXISTS internal_os.receivables (
  id BIGSERIAL PRIMARY KEY,
  company_id BIGINT NOT NULL REFERENCES internal_os.companies(id),
  project_id BIGINT REFERENCES internal_os.projects(id) ON DELETE SET NULL,
  category_id BIGINT REFERENCES internal_os.financial_categories(id) ON DELETE SET NULL,
  description TEXT NOT NULL,
  expected_amount NUMERIC(14,2) NOT NULL CHECK (expected_amount >= 0),
  received_amount NUMERIC(14,2) NOT NULL DEFAULT 0.00 CHECK (received_amount >= 0),
  currency TEXT NOT NULL DEFAULT 'BRL',
  due_date DATE NOT NULL,
  status TEXT NOT NULL DEFAULT 'planned'
    CHECK (status IN ('planned', 'invoiced', 'partial', 'paid', 'overdue', 'cancelled')),
  invoice_ref TEXT,
  created_by INTEGER,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_internal_os_receivables_due
  ON internal_os.receivables (status, due_date);

CREATE TABLE IF NOT EXISTS internal_os.payables (
  id BIGSERIAL PRIMARY KEY,
  vendor_name TEXT NOT NULL,
  project_id BIGINT REFERENCES internal_os.projects(id) ON DELETE SET NULL,
  category_id BIGINT REFERENCES internal_os.financial_categories(id) ON DELETE SET NULL,
  description TEXT NOT NULL,
  expected_amount NUMERIC(14,2) NOT NULL CHECK (expected_amount >= 0),
  paid_amount NUMERIC(14,2) NOT NULL DEFAULT 0.00 CHECK (paid_amount >= 0),
  currency TEXT NOT NULL DEFAULT 'BRL',
  due_date DATE NOT NULL,
  status TEXT NOT NULL DEFAULT 'planned'
    CHECK (status IN ('planned', 'partial', 'paid', 'overdue', 'cancelled')),
  created_by INTEGER,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS internal_os.financial_transactions (
  id BIGSERIAL PRIMARY KEY,
  account_id BIGINT NOT NULL REFERENCES internal_os.financial_accounts(id),
  category_id BIGINT REFERENCES internal_os.financial_categories(id) ON DELETE SET NULL,
  receivable_id BIGINT REFERENCES internal_os.receivables(id) ON DELETE SET NULL,
  payable_id BIGINT REFERENCES internal_os.payables(id) ON DELETE SET NULL,
  direction TEXT NOT NULL CHECK (direction IN ('inflow', 'outflow')),
  kind TEXT NOT NULL DEFAULT 'settlement' CHECK (kind IN ('settlement', 'reversal', 'manual')),
  amount NUMERIC(14,2) NOT NULL CHECK (amount > 0),
  currency TEXT NOT NULL DEFAULT 'BRL',
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  description TEXT NOT NULL,
  reconciled BOOLEAN NOT NULL DEFAULT FALSE,
  reversed_transaction_id BIGINT REFERENCES internal_os.financial_transactions(id),
  created_by INTEGER,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
