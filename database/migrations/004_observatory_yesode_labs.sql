-- ==============================================================================
-- YESODE OBSERVATORY · Migration 004 (Serviço Independente yesode-labs)
-- Idempotente, segura para execução concorrente e compatível com bancos Neon
-- já provisionados (sem recriar tabelas).
-- ==============================================================================

DO $$
DECLARE
  con_name TEXT;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext('observatory_004_yesode_labs'));

  SELECT c.conname INTO con_name
  FROM pg_constraint c
  JOIN pg_class t ON c.conrelid = t.oid
  JOIN pg_namespace n ON t.relnamespace = n.oid
  WHERE n.nspname = 'public'
    AND t.relname = 'observatory_services'
    AND c.contype = 'c'
    AND pg_get_constraintdef(c.oid) LIKE '%slug%'
  LIMIT 1;

  IF con_name IS NOT NULL THEN
    EXECUTE format('ALTER TABLE public.observatory_services DROP CONSTRAINT %I', con_name);
  END IF;

  BEGIN
    ALTER TABLE public.observatory_services
      ADD CONSTRAINT observatory_services_slug_check
      CHECK (slug IN ('yesode', 'yesode-labs', 'moven', 'see-you', 'wedding-web', 'wedding-photos'));
  EXCEPTION
    WHEN duplicate_object THEN NULL;
  END;
END $$;

INSERT INTO public.observatory_services (
  slug,
  display_name,
  base_url,
  health_url,
  has_remote_db,
  has_cloud_storage,
  is_enabled
)
VALUES (
  'yesode-labs',
  'Yesode Labs',
  'https://labs.yesode.com',
  'https://labs.yesode.com/api/health',
  FALSE,
  FALSE,
  FALSE
)
ON CONFLICT (slug) DO NOTHING;
