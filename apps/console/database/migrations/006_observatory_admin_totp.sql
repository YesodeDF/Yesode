-- Migration 006: Add TOTP 2FA columns to observatory_admin_users (idempotent)
ALTER TABLE public.observatory_admin_users
  ADD COLUMN IF NOT EXISTS totp_secret_encrypted TEXT;

ALTER TABLE public.observatory_admin_users
  ADD COLUMN IF NOT EXISTS totp_enabled BOOLEAN NOT NULL DEFAULT FALSE;
