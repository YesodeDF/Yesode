-- ==============================================================================
-- YESODE OBSERVATORY · Migration 002 (Credenciais Admin & Chaves no Neon)
-- Remove qualquer senha estática/mockada do código e centraliza hash scrypt
-- + controle de versão de sessão no Neon Postgres.
-- ==============================================================================

CREATE TABLE IF NOT EXISTS observatory_admin_users (
  id BIGSERIAL PRIMARY KEY,
  username TEXT NOT NULL UNIQUE,
  email TEXT NOT NULL DEFAULT 'filipe.nogueira@yesode.com',
  password_hash TEXT NOT NULL,
  session_version INTEGER NOT NULL DEFAULT 1,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  last_login_at TIMESTAMPTZ,
  password_updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS observatory_security_config (
  config_key TEXT PRIMARY KEY,
  secret_value TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
