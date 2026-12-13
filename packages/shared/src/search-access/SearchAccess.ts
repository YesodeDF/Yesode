export interface SearchAccessSql {
  query(sql: string, params?: unknown[]): Promise<Record<string, unknown>[]>;
}

export const SEARCH_ACCESS_DDL = [
  `CREATE TABLE IF NOT EXISTS client_portal.search_access (
    company_id BIGINT PRIMARY KEY REFERENCES internal_os.companies(id) ON DELETE CASCADE,
    enabled BOOLEAN NOT NULL DEFAULT FALSE,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE TABLE IF NOT EXISTS client_portal.search_property_grants (
    property_id BIGINT PRIMARY KEY REFERENCES seo_intelligence.seo_properties(id) ON DELETE CASCADE,
    company_id BIGINT NOT NULL REFERENCES client_portal.search_access(company_id) ON DELETE CASCADE,
    granted_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
];

export class SearchAccess {
  constructor(private readonly sql: SearchAccessSql) {}

  async isEnabled(companyId: number): Promise<boolean> {
    const rows = await this.sql.query(
      'SELECT enabled FROM client_portal.search_access WHERE company_id = $1', [companyId],
    );
    return rows[0]?.enabled === true;
  }

  async listProjects(companyId: number) {
    return this.sql.query(`
      SELECT p.id, p.name, p.base_url, p.verification_status
      FROM client_portal.search_property_grants g
      JOIN client_portal.search_access a ON a.company_id = g.company_id AND a.enabled
      JOIN seo_intelligence.seo_properties p ON p.id = g.property_id
      WHERE g.company_id = $1 AND p.verification_status IN ('verified_owner','dns_txt','meta_tag')
      ORDER BY p.id DESC LIMIT 100`, [companyId]);
  }

  async listRuns(companyId: number, propertyId: number) {
    return this.sql.query(`
      SELECT r.id, r.status, r.pages_crawled, r.pages_failed, r.created_at, r.finished_at
      FROM seo_intelligence.seo_crawl_runs r
      JOIN seo_intelligence.seo_properties p ON p.id = r.property_id
      JOIN client_portal.search_property_grants g ON g.property_id = p.id
      JOIN client_portal.search_access a ON a.company_id = g.company_id AND a.enabled
      WHERE g.company_id = $1 AND p.id = $2
      AND p.verification_status IN ('verified_owner','dns_txt','meta_tag')
      AND r.status IN ('completed','completed_with_errors')
      AND r.created_at >= g.granted_at
      ORDER BY r.id DESC LIMIT 50`, [companyId, propertyId]);
  }

  async listFindings(companyId: number, runId: number) {
    return this.sql.query(`
      SELECT o.issue_code, o.classification, o.severity, i.title, COUNT(*)::int AS affected_count
      FROM seo_intelligence.seo_issue_occurrences o
      JOIN seo_intelligence.seo_issues i ON i.code = o.issue_code
      JOIN seo_intelligence.seo_crawl_runs r ON r.id = o.crawl_run_id AND r.property_id = o.property_id
      JOIN seo_intelligence.seo_properties p ON p.id = r.property_id
      JOIN client_portal.search_property_grants g ON g.property_id = p.id
      JOIN client_portal.search_access a ON a.company_id = g.company_id AND a.enabled
      WHERE g.company_id = $1 AND r.id = $2
      AND p.verification_status IN ('verified_owner','dns_txt','meta_tag')
      AND r.status IN ('completed','completed_with_errors') AND r.created_at >= g.granted_at
      GROUP BY o.issue_code, o.classification, o.severity, i.title
      ORDER BY o.classification, o.severity, o.issue_code LIMIT 200`, [companyId, runId]);
  }
}
