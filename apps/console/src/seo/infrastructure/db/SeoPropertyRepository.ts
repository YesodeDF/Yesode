import crypto from 'node:crypto';
import type { AccessPolicy, ExpectedIndexation } from '@yesode/seo-core';
import type { InternalSqlRunner } from '../../../internal-os/InternalOsDb.ts';

export interface SeoPropertyRecord {
  id: number;
  companyId: string | null;
  groupKey: string;
  name: string;
  baseUrl: string;
  defaultAccessPolicy: AccessPolicy;
  defaultExpectedIndexation: ExpectedIndexation;
  verificationStatus: string;
  verificationToken: string | null;
  crawlConfigJson: Record<string, unknown>;
}

export interface FrontierItem {
  id: number;
  crawlRunId: number;
  normalizedUrl: string;
  depth: number;
  status: 'pending' | 'processing' | 'completed' | 'failed' | 'skipped';
  attemptCount: number;
  discoveredBy: 'seed' | 'sitemap' | 'link';
}

export interface FrontierStatusCounts {
  pending: number;
  processing: number;
  completed: number;
  failed: number;
  skipped: number;
  nextPendingAtMs: number | null;
}

export class SeoRepository {
  private readonly sql: InternalSqlRunner;

  constructor(sql: InternalSqlRunner) {
    this.sql = sql;
  }

  public async seedDefaultYesodeProperties(): Promise<void> {
    const defaults: Array<{
      name: string;
      baseUrl: string;
      groupKey: string;
      access: AccessPolicy;
      indexation: ExpectedIndexation;
      routes: Array<{ path: string; priority: number; access: AccessPolicy; indexation: ExpectedIndexation }>;
    }> = [
      {
        name: 'Yesode Website',
        baseUrl: 'https://yesode.com',
        groupKey: 'yesode-core',
        access: 'public',
        indexation: 'indexable',
        routes: [
          { path: '/pt/*', priority: 100, access: 'public', indexation: 'indexable' },
          { path: '/en/*', priority: 100, access: 'public', indexation: 'indexable' },
          { path: '/es/*', priority: 100, access: 'public', indexation: 'indexable' },
        ],
      },
      {
        name: 'Yesode Labs',
        baseUrl: 'https://labs.yesode.com',
        groupKey: 'yesode-core',
        access: 'public',
        indexation: 'indexable',
        routes: [
          { path: '/api/*', priority: 200, access: 'restricted', indexation: 'noindex' },
        ],
      },
      {
        name: 'Yesode Console',
        baseUrl: 'https://console.yesode.com',
        groupKey: 'yesode-core',
        access: 'restricted',
        indexation: 'noindex',
        routes: [
          { path: '/login', priority: 200, access: 'public', indexation: 'noindex' },
        ],
      },
      {
        name: 'Yesode Portal',
        baseUrl: 'https://portal.yesode.com',
        groupKey: 'yesode-core',
        access: 'authenticated',
        indexation: 'not_applicable',
        routes: [
          { path: '/login', priority: 200, access: 'public', indexation: 'noindex' },
          { path: '/projects/*', priority: 150, access: 'authenticated', indexation: 'not_applicable' },
        ],
      },
    ];

    for (const item of defaults) {
      const inserted = await this.sql.query(
        `INSERT INTO seo_intelligence.seo_properties
           (group_key, name, base_url, default_access_policy, default_expected_indexation, verification_status, verification_token)
         VALUES ($1, $2, $3, $4, $5, 'verified_owner', $6)
         ON CONFLICT (base_url) DO UPDATE SET
           name = EXCLUDED.name,
           group_key = EXCLUDED.group_key
         RETURNING id`,
        [
          item.groupKey,
          item.name,
          item.baseUrl,
          item.access,
          item.indexation,
          `yesode-verify-${crypto.randomBytes(12).toString('hex')}`,
        ],
      );
      const propertyId = Number(inserted[0].id);
      for (const route of item.routes) {
        await this.sql.query(
          `INSERT INTO seo_intelligence.seo_property_route_policies
             (property_id, path_pattern, priority, access_policy, expected_indexation)
           VALUES ($1, $2, $3, $4, $5)
           ON CONFLICT (property_id, path_pattern) DO NOTHING`,
          [propertyId, route.path, route.priority, route.access, route.indexation],
        );
      }
    }
  }

  public async listProperties(): Promise<SeoPropertyRecord[]> {
    const rows = await this.sql.query(
      `SELECT id, company_id, group_key, name, base_url, default_access_policy,
              default_expected_indexation, verification_status, verification_token, crawl_config_json
       FROM seo_intelligence.seo_properties
       ORDER BY id ASC`,
    );
    return rows.map((r) => ({
      id: Number(r.id),
      companyId: r.company_id ? String(r.company_id) : null,
      groupKey: String(r.group_key),
      name: String(r.name),
      baseUrl: String(r.base_url),
      defaultAccessPolicy: String(r.default_access_policy) as AccessPolicy,
      defaultExpectedIndexation: String(r.default_expected_indexation) as ExpectedIndexation,
      verificationStatus: String(r.verification_status),
      verificationToken: r.verification_token ? String(r.verification_token) : null,
      crawlConfigJson: (r.crawl_config_json as Record<string, unknown>) || {},
    }));
  }

  public async enqueueCrawlRun(input: {
    propertyId: number;
    mode?: 'http_only' | 'http_plus_js';
    triggerType?: 'manual' | 'scheduled' | 'ci_gate';
    maxPages?: number;
    seedUrls: string[];
  }): Promise<number> {
    const prevRows = await this.sql.query(
      `SELECT id FROM seo_intelligence.seo_crawl_runs
       WHERE property_id = $1 AND status IN ('completed', 'completed_with_errors')
       ORDER BY id DESC LIMIT 1`,
      [input.propertyId],
    );
    const diffBaseRunId = prevRows[0]?.id ? Number(prevRows[0].id) : null;

    const runRows = await this.sql.query(
      `INSERT INTO seo_intelligence.seo_crawl_runs
         (property_id, trigger_type, mode, status, max_pages, diff_base_run_id)
       VALUES ($1, $2, $3, 'queued', $4, $5)
       RETURNING id`,
      [
        input.propertyId,
        input.triggerType || 'manual',
        input.mode || 'http_only',
        input.maxPages ?? 250,
        diffBaseRunId,
      ],
    );
    const runId = Number(runRows[0].id);

    for (const seedUrl of input.seedUrls) {
      await this.sql.query(
        `INSERT INTO seo_intelligence.seo_crawl_frontier
           (crawl_run_id, normalized_url, depth, status, discovered_by)
         VALUES ($1, $2, 0, 'pending', 'seed')
         ON CONFLICT (crawl_run_id, normalized_url) DO NOTHING`,
        [runId, seedUrl],
      );
    }

    return runId;
  }

  public async acquireFrontierBatch(
    crawlRunId: number,
    leaseOwner: string,
    batchSize = 5,
    leaseSeconds = 120,
  ): Promise<FrontierItem[]> {
    const rows = await this.sql.query(
      `WITH picked AS (
         SELECT id
         FROM seo_intelligence.seo_crawl_frontier
         WHERE crawl_run_id = $1
           AND status = 'pending'
           AND next_attempt_at <= NOW()
         ORDER BY depth ASC, id ASC
         LIMIT $2
         FOR UPDATE SKIP LOCKED
       )
       UPDATE seo_intelligence.seo_crawl_frontier f
       SET status = 'processing',
           lease_owner = $3,
           lease_expires_at = NOW() + ($4 || ' seconds')::interval,
           updated_at = NOW()
       FROM picked
       WHERE f.id = picked.id
       RETURNING f.id, f.crawl_run_id, f.normalized_url, f.depth, f.status, f.attempt_count, f.discovered_by`,
      [crawlRunId, batchSize, leaseOwner, String(leaseSeconds)],
    );

    return rows.map((r) => ({
      id: Number(r.id),
      crawlRunId: Number(r.crawl_run_id),
      normalizedUrl: String(r.normalized_url),
      depth: Number(r.depth),
      status: String(r.status) as FrontierItem['status'],
      attemptCount: Number(r.attempt_count),
      discoveredBy: String(r.discovered_by) as FrontierItem['discoveredBy'],
    }));
  }

  public async renewFrontierLease(
    frontierId: number,
    leaseOwner: string,
    leaseSeconds = 120,
  ): Promise<boolean> {
    const rows = await this.sql.query(
      `UPDATE seo_intelligence.seo_crawl_frontier
       SET lease_expires_at = NOW() + ($3 || ' seconds')::interval,
           updated_at = NOW()
       WHERE id = $1 AND status = 'processing' AND lease_owner = $2
       RETURNING id`,
      [frontierId, leaseOwner, String(leaseSeconds)],
    );
    return rows.length > 0;
  }

  public async updateRunHeartbeat(crawlRunId: number): Promise<void> {
    await this.sql.query(
      `UPDATE seo_intelligence.seo_crawl_runs
       SET worker_heartbeat_at = NOW()
       WHERE id = $1 AND status = 'running'`,
      [crawlRunId],
    );
  }

  public async getFrontierStatusCounts(crawlRunId: number): Promise<FrontierStatusCounts> {
    const rows = await this.sql.query(
      `SELECT
         COUNT(*) FILTER (WHERE status = 'pending')::int AS pending,
         COUNT(*) FILTER (WHERE status = 'processing')::int AS processing,
         COUNT(*) FILTER (WHERE status = 'completed')::int AS completed,
         COUNT(*) FILTER (WHERE status = 'failed')::int AS failed,
         COUNT(*) FILTER (WHERE status = 'skipped')::int AS skipped,
         MIN(next_attempt_at) FILTER (WHERE status = 'pending') AS next_pending_at
       FROM seo_intelligence.seo_crawl_frontier
       WHERE crawl_run_id = $1`,
      [crawlRunId],
    );
    const r = rows[0] || {};
    return {
      pending: Number(r.pending || 0),
      processing: Number(r.processing || 0),
      completed: Number(r.completed || 0),
      failed: Number(r.failed || 0),
      skipped: Number(r.skipped || 0),
      nextPendingAtMs: r.next_pending_at ? new Date(String(r.next_pending_at)).getTime() : null,
    };
  }

  public async markFrontierRetryOrFail(
    frontierId: number,
    errorMessage: string,
    maxAttempts = 3,
    backoffSeconds = 5,
  ): Promise<'pending' | 'failed'> {
    const rows = await this.sql.query(
      `UPDATE seo_intelligence.seo_crawl_frontier
       SET attempt_count = attempt_count + 1,
           status = CASE WHEN attempt_count + 1 >= $2 THEN 'failed' ELSE 'pending' END,
           next_attempt_at = NOW() + ($3 || ' seconds')::interval,
           lease_owner = NULL,
           lease_expires_at = NULL,
           last_error = $4,
           updated_at = NOW()
       WHERE id = $1
       RETURNING status`,
      [frontierId, maxAttempts, String(backoffSeconds), errorMessage.slice(0, 500)],
    );
    return String(rows[0]?.status || 'failed') === 'pending' ? 'pending' : 'failed';
  }

  public async recoverExpiredLeases(crawlRunId: number, maxAttempts = 3): Promise<number> {
    const rows = await this.sql.query(
      `UPDATE seo_intelligence.seo_crawl_frontier
       SET attempt_count = attempt_count + 1,
           status = CASE WHEN attempt_count + 1 >= $2 THEN 'failed' ELSE 'pending' END,
           lease_owner = NULL,
           lease_expires_at = NULL,
           last_error = 'lease expired before completion',
           updated_at = NOW()
       WHERE crawl_run_id = $1
         AND status = 'processing'
         AND lease_expires_at < NOW()
       RETURNING id`,
      [crawlRunId, maxAttempts],
    );
    return rows.length;
  }
}
