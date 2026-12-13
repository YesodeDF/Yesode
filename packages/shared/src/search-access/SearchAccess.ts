export interface SearchAccessSql {
  query(sql: string, params?: unknown[]): Promise<Record<string, unknown>[]>;
}

export const VERIFIED_PROPERTY_STATUSES = [
  'verified_owner',
  'verified_dns',
  'verified_meta',
] as const;

export const ALL_VERIFICATION_STATUSES = [
  'pending',
  ...VERIFIED_PROPERTY_STATUSES,
] as const;

export type VerifiedPropertyStatus = (typeof VERIFIED_PROPERTY_STATUSES)[number];
export type VerificationStatus = (typeof ALL_VERIFICATION_STATUSES)[number];

export interface SearchEntitlement {
  companyId: number;
  planTier: 'starter' | 'growth' | 'enterprise';
  maxProjects: number;
  monthlyAuditLimit: number;
  maxPagesPerAudit: number;
  auditsUsedCurrentPeriod: number;
  periodStartedAt: string;
}

export function isVerifiedPropertyStatus(status: string): status is VerifiedPropertyStatus {
  return (VERIFIED_PROPERTY_STATUSES as readonly string[]).includes(status);
}

export function isSearchAccessNotProvisionedError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const code = (err as { code?: unknown }).code;
  if (code === '42P01') return true;
  const msg = (err as { message?: unknown }).message;
  return typeof msg === 'string' && msg.includes('client_portal.search_') && msg.includes('does not exist');
}

/**
 * @deprecated Use migration `303_search_access_and_verification_vocab.sql` instead of runtime DDL.
 */
export const SEARCH_ACCESS_DDL = [
  `CREATE SCHEMA IF NOT EXISTS client_portal`,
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
      'SELECT enabled FROM client_portal.search_access WHERE company_id = $1',
      [companyId],
    );
    return rows[0]?.enabled === true;
  }

  async getEntitlement(companyId: number): Promise<SearchEntitlement> {
    const rows = await this.sql.query(
      `SELECT company_id, plan_tier, max_projects, monthly_audit_limit, max_pages_per_audit,
              audits_used_current_period, period_started_at
       FROM client_portal.search_entitlements
       WHERE company_id = $1
       LIMIT 1`,
      [companyId],
    );
    const r = rows[0];
    if (!r) {
      return {
        companyId,
        planTier: 'starter',
        maxProjects: 1,
        monthlyAuditLimit: 4,
        maxPagesPerAudit: 250,
        auditsUsedCurrentPeriod: 0,
        periodStartedAt: new Date().toISOString(),
      };
    }
    return {
      companyId: Number(r.company_id),
      planTier: String(r.plan_tier) as SearchEntitlement['planTier'],
      maxProjects: Number(r.max_projects),
      monthlyAuditLimit: Number(r.monthly_audit_limit),
      maxPagesPerAudit: Number(r.max_pages_per_audit),
      auditsUsedCurrentPeriod: Number(r.audits_used_current_period),
      periodStartedAt: String(r.period_started_at),
    };
  }

  async listProjects(companyId: number) {
    return this.sql.query(
      `SELECT p.id, p.name, p.base_url, p.verification_status
       FROM client_portal.search_property_grants g
       JOIN client_portal.search_access a ON a.company_id = g.company_id AND a.enabled = TRUE
       JOIN seo_intelligence.seo_properties p ON p.id = g.property_id
       WHERE g.company_id = $1
         AND p.verification_status IN ('verified_owner', 'verified_dns', 'verified_meta')
         AND p.default_access_policy = 'public'
       ORDER BY p.id DESC
       LIMIT 100`,
      [companyId],
    );
  }

  async listRuns(companyId: number, propertyId: number) {
    return this.sql.query(
      `SELECT r.id, r.status, r.pages_crawled, r.pages_failed, r.created_at, r.finished_at
       FROM seo_intelligence.seo_crawl_runs r
       JOIN seo_intelligence.seo_properties p ON p.id = r.property_id
       JOIN client_portal.search_property_grants g ON g.property_id = p.id
       JOIN client_portal.search_access a ON a.company_id = g.company_id AND a.enabled = TRUE
       WHERE g.company_id = $1
         AND p.id = $2
         AND p.verification_status IN ('verified_owner', 'verified_dns', 'verified_meta')
         AND p.default_access_policy = 'public'
         AND r.status IN ('completed', 'completed_with_errors')
         AND r.created_at >= g.granted_at
       ORDER BY r.id DESC
       LIMIT 50`,
      [companyId, propertyId],
    );
  }

  async listFindings(companyId: number, runId: number) {
    return this.sql.query(
      `SELECT o.issue_code, o.classification, o.severity, i.title, COUNT(*)::int AS affected_count
       FROM seo_intelligence.seo_issue_occurrences o
       JOIN seo_intelligence.seo_issues i ON i.code = o.issue_code
       JOIN seo_intelligence.seo_crawl_runs r ON r.id = o.crawl_run_id AND r.property_id = o.property_id
       JOIN seo_intelligence.seo_properties p ON p.id = r.property_id
       JOIN client_portal.search_property_grants g ON g.property_id = p.id
       JOIN client_portal.search_access a ON a.company_id = g.company_id AND a.enabled = TRUE
       WHERE g.company_id = $1
         AND r.id = $2
         AND p.verification_status IN ('verified_owner', 'verified_dns', 'verified_meta')
         AND p.default_access_policy = 'public'
         AND r.status IN ('completed', 'completed_with_errors')
         AND r.created_at >= g.granted_at
       GROUP BY o.issue_code, o.classification, o.severity, i.title
       ORDER BY o.classification, o.severity, o.issue_code
       LIMIT 200`,
      [companyId, runId],
    );
  }

  async listRecommendations(companyId: number, runId: number) {
    return this.sql.query(
      `SELECT rec.issue_code, COALESCE(rec.title, i.title) AS title, rec.priority_score,
              rec.affected_urls_count, COALESCE(rec.proposed_fix, i.remediation_guide) AS remediation_guide,
              rec.impact, rec.effort
       FROM seo_intelligence.seo_recommendations rec
       JOIN seo_intelligence.seo_issues i ON i.code = rec.issue_code
       JOIN seo_intelligence.seo_crawl_runs r ON r.id = rec.crawl_run_id AND r.property_id = rec.property_id
       JOIN seo_intelligence.seo_properties p ON p.id = r.property_id
       JOIN client_portal.search_property_grants g ON g.property_id = p.id
       JOIN client_portal.search_access a ON a.company_id = g.company_id AND a.enabled = TRUE
       WHERE g.company_id = $1
         AND r.id = $2
         AND p.verification_status IN ('verified_owner', 'verified_dns', 'verified_meta')
         AND p.default_access_policy = 'public'
         AND r.status IN ('completed', 'completed_with_errors')
         AND r.created_at >= g.granted_at
       ORDER BY rec.priority_score DESC, rec.id ASC
       LIMIT 50`,
      [companyId, runId],
    );
  }

  async listAuditRequests(companyId: number, propertyId?: number) {
    if (propertyId) {
      return this.sql.query(
        `SELECT req.id, req.property_id, p.name AS property_name, req.status, req.crawl_run_id,
                req.created_at, req.updated_at
         FROM client_portal.search_audit_requests req
         JOIN client_portal.search_property_grants g ON g.property_id = req.property_id AND g.company_id = req.company_id
         JOIN seo_intelligence.seo_properties p ON p.id = req.property_id
         WHERE req.company_id = $1
           AND req.property_id = $2
           AND p.verification_status IN ('verified_owner', 'verified_dns', 'verified_meta')
           AND p.default_access_policy = 'public'
         ORDER BY req.id DESC
         LIMIT 20`,
        [companyId, propertyId],
      );
    }
    return this.sql.query(
      `SELECT req.id, req.property_id, p.name AS property_name, req.status, req.crawl_run_id,
              req.created_at, req.updated_at
       FROM client_portal.search_audit_requests req
       JOIN client_portal.search_property_grants g ON g.property_id = req.property_id AND g.company_id = req.company_id
       JOIN seo_intelligence.seo_properties p ON p.id = req.property_id
       WHERE req.company_id = $1
         AND p.verification_status IN ('verified_owner', 'verified_dns', 'verified_meta')
         AND p.default_access_policy = 'public'
       ORDER BY req.id DESC
       LIMIT 20`,
      [companyId],
    );
  }

  async requestAudit(
    companyId: number,
    propertyId: number,
    requestedByUserId: number,
  ): Promise<{ ok: true; request: Record<string, unknown> } | { ok: false; reason: 'not_eligible' | 'active_request' | 'quota_exceeded' }> {
    const eligible = await this.sql.query(
      `SELECT p.id
       FROM client_portal.search_property_grants g
       JOIN client_portal.search_access a ON a.company_id = g.company_id AND a.enabled = TRUE
       JOIN seo_intelligence.seo_properties p ON p.id = g.property_id
       WHERE g.company_id = $1
         AND p.id = $2
         AND p.verification_status IN ('verified_owner', 'verified_dns', 'verified_meta')
         AND p.default_access_policy = 'public'
       LIMIT 1`,
      [companyId, propertyId],
    );
    if (eligible.length === 0) {
      return { ok: false, reason: 'not_eligible' };
    }

    const active = await this.sql.query(
      `SELECT id FROM client_portal.search_audit_requests
       WHERE company_id = $1 AND property_id = $2 AND status IN ('requested', 'queued', 'running')
       LIMIT 1`,
      [companyId, propertyId],
    );
    if (active.length > 0) {
      return { ok: false, reason: 'active_request' };
    }

    // Ensure default entitlement row exists before atomic quota increment
    await this.sql.query(
      `INSERT INTO client_portal.search_entitlements (company_id)
       VALUES ($1)
       ON CONFLICT (company_id) DO NOTHING`,
      [companyId],
    );

    const consumed = await this.sql.query(
      `UPDATE client_portal.search_entitlements
       SET audits_used_current_period = audits_used_current_period + 1,
           updated_at = NOW()
       WHERE company_id = $1
         AND audits_used_current_period < monthly_audit_limit
       RETURNING company_id, audits_used_current_period, monthly_audit_limit`,
      [companyId],
    );
    if (consumed.length === 0) {
      return { ok: false, reason: 'quota_exceeded' };
    }

    try {
      const inserted = await this.sql.query(
        `INSERT INTO client_portal.search_audit_requests
           (company_id, property_id, requested_by_user_id, status)
         VALUES ($1, $2, $3, 'requested')
         RETURNING id, company_id, property_id, status, created_at`,
        [companyId, propertyId, requestedByUserId],
      );
      return { ok: true, request: inserted[0] };
    } catch (err) {
      // Compensate quota if concurrent insert hit uq_search_active_audit_request
      await this.sql.query(
        `UPDATE client_portal.search_entitlements
         SET audits_used_current_period = GREATEST(0, audits_used_current_period - 1),
             updated_at = NOW()
         WHERE company_id = $1`,
        [companyId],
      ).catch(() => undefined);
      const code = (err as { code?: unknown })?.code;
      if (code === '23505') {
        return { ok: false, reason: 'active_request' };
      }
      throw err;
    }
  }
}
