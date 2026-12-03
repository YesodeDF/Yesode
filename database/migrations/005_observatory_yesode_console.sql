-- Migration 005: Register 'yesode-console' service in Observatory (idempotent)
-- Safe for both legacy provisioned Neon databases and fresh databases.

DO $$
DECLARE
  constraint_name TEXT;
BEGIN
  SELECT c.conname INTO constraint_name
  FROM pg_constraint c
  JOIN pg_class t ON c.conrelid = t.oid
  JOIN pg_namespace n ON t.relnamespace = n.oid
  WHERE n.nspname = 'public'
    AND t.relname = 'observatory_services'
    AND c.contype = 'c'
    AND pg_get_constraintdef(c.oid) LIKE '%slug%'
  LIMIT 1;

  IF constraint_name IS NOT NULL THEN
    EXECUTE format('ALTER TABLE public.observatory_services DROP CONSTRAINT %I', constraint_name);
  END IF;
END $$;

ALTER TABLE public.observatory_services
  ADD CONSTRAINT observatory_services_slug_check
  CHECK (slug IN ('yesode', 'yesode-labs', 'yesode-console', 'moven', 'see-you', 'wedding-web', 'wedding-photos'));

INSERT INTO public.observatory_services (
  slug, display_name, base_url, health_url, has_remote_db, has_cloud_storage, is_enabled
)
VALUES (
  'yesode-console',
  'Yesode Console',
  'https://console.yesode.com',
  'https://console.yesode.com/api/health',
  FALSE,
  FALSE,
  FALSE
)
ON CONFLICT (slug) DO NOTHING;
