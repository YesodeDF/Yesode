-- Drop old constraint first, normalize legacy verification_status values, then enforce unified CHECK
ALTER TABLE seo_intelligence.seo_properties
  DROP CONSTRAINT IF EXISTS seo_properties_verification_status_check;

UPDATE seo_intelligence.seo_properties
SET verification_status = CASE verification_status
  WHEN 'dns_txt' THEN 'verified_dns'
  WHEN 'meta_tag' THEN 'verified_meta'
  ELSE verification_status
END
WHERE verification_status IN ('dns_txt', 'meta_tag');

ALTER TABLE seo_intelligence.seo_properties
  ADD CONSTRAINT seo_properties_verification_status_check
  CHECK (verification_status IN ('pending', 'verified_owner', 'verified_dns', 'verified_meta'));

CREATE SCHEMA IF NOT EXISTS client_portal;

CREATE TABLE IF NOT EXISTS client_portal.search_access (
  company_id BIGINT PRIMARY KEY REFERENCES internal_os.companies(id) ON DELETE CASCADE,
  enabled BOOLEAN NOT NULL DEFAULT FALSE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS client_portal.search_property_grants (
  property_id BIGINT PRIMARY KEY REFERENCES seo_intelligence.seo_properties(id) ON DELETE CASCADE,
  company_id BIGINT NOT NULL REFERENCES client_portal.search_access(company_id) ON DELETE CASCADE,
  granted_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_search_property_grants_company
  ON client_portal.search_property_grants (company_id, property_id);

CREATE OR REPLACE VIEW client_portal.v_customer_search_properties AS
SELECT
  g.company_id,
  g.granted_at,
  p.id AS property_id,
  p.name,
  p.base_url,
  p.verification_status,
  p.default_access_policy
FROM client_portal.search_property_grants g
JOIN client_portal.search_access a ON a.company_id = g.company_id AND a.enabled = TRUE
JOIN seo_intelligence.seo_properties p ON p.id = g.property_id
WHERE p.verification_status IN ('verified_owner', 'verified_dns', 'verified_meta')
  AND p.default_access_policy = 'public';
