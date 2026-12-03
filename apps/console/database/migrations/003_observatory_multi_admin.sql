-- ==============================================================================
-- YESODE OBSERVATORY · Migration 003 (Multi-Usuário Admin por E-mail no Neon)
-- Garante unicidade por e-mail em lowercase para suportar múltiplos operadores
-- (ex.: filipe.nogueira@yesode.com e davi.ribeiro@yesode.com).
-- ==============================================================================

CREATE UNIQUE INDEX IF NOT EXISTS uidx_observatory_admin_email
  ON observatory_admin_users (LOWER(email));
