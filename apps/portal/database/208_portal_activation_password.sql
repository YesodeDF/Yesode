ALTER TABLE client_portal.users
  ADD COLUMN IF NOT EXISTS password_hash TEXT,
  ADD COLUMN IF NOT EXISTS activated_at TIMESTAMPTZ;

ALTER TABLE client_portal.invitations
  ADD COLUMN IF NOT EXISTS activation_code_hash TEXT UNIQUE;
