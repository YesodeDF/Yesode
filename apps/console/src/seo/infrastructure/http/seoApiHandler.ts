import crypto from 'node:crypto';
import { isSearchAccessNotProvisionedError } from '../../../../../../packages/shared/src/search-access/SearchAccess.ts';
import dns from 'node:dns/promises';
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { SEO_DIMENSIONS, assertStaticUrlSafe } from '@yesode/seo-core';
import { getObservatoryRuntime } from '../../../observatory/application/ObservatoryContainer.ts';
import { AdminCookieSessionManager } from '../../../observatory/infrastructure/security/AdminCookieSessionManager.ts';
import {
  HttpDomainError,
  handleObservatoryHttpError,
  parseJsonBody,
} from '../../../observatory/infrastructure/http/httpUtils.ts';
import { AdminHostGuard } from '../../../security/AdminHostGuard.ts';
import { AuthorizationGuard, ForbiddenRoleError } from '../../../security/AuthorizationGuard.ts';
import { AuditLogService } from '../../../audit/AuditLogService.ts';
import { createNeonSqlRunner, type InternalSqlRunner } from '../../../internal-os/InternalOsDb.ts';
import { ensureSeoSchema } from '../db/SeoSchemaBootstrap.ts';
import { SeoRepository } from '../db/SeoPropertyRepository.ts';
import { GeoBenchmarkRepository } from '../db/GeoBenchmarkRepository.ts';
import {
  GEO_ENGINE_SURFACES,
  type GeoCollectionStatus,
  type GeoEngineSurface,
} from '../../domain/geoBenchmark.ts';
import {
  SeoAuditService,
  isManualTaskTransitionAllowed,
  type SeoTaskStatus,
} from '../../audit/SeoAuditService.ts';
import {
  purgeExpiredSnapshots,
  resolveSnapshotStorageFromEnv,
} from '../storage/SnapshotStorageAdapters.ts';
import { IntegrationSecretCipher } from '../crypto/IntegrationSecretCipher.ts';
import {
  GithubIssueRestAdapter,
  formatSeoTaskIssueBody,
  type GithubIssuePort,
} from '../github/GithubIssueAdapter.ts';
import {
  fetchWithSsrfAndRedirects,
  type HttpFetcherOptions,
} from '../../../../worker/seo/HttpFetcher.ts';

function isOwnYesodeDomain(rawUrl: string): boolean {
  try {
    const host = new URL(rawUrl).hostname.toLowerCase();
    return host === 'yesode.com' || host.endsWith('.yesode.com');
  } catch {
    return false;
  }
}

function stripWwwPrefix(hostname: string): string {
  const lower = hostname.toLowerCase();
  return lower.startsWith('www.') ? lower.slice(4) : lower;
}

function isSameVerificationDomain(baseUrl: string, finalUrl: string): boolean {
  try {
    const baseHost = stripWwwPrefix(new URL(baseUrl).hostname);
    const finalHost = stripWwwPrefix(new URL(finalUrl).hostname);
    return Boolean(baseHost) && baseHost === finalHost;
  } catch {
    return false;
  }
}

async function dispatchGithubWorkerWorkflow(
  runId: number,
): Promise<{ dispatched: boolean; error: string | null }> {
  const token = process.env.SEO_GITHUB_TOKEN?.trim();
  const ownerRepo = process.env.SEO_WORKER_REPO?.trim() || 'YesodeDF/Yesode';
  if (!token || !ownerRepo.includes('/')) {
    return { dispatched: false, error: 'SEO_GITHUB_TOKEN or SEO_WORKER_REPO is not configured.' };
  }

  try {
    const [owner, repo] = ownerRepo.split('/');
    const res = await fetch(
      `https://api.github.com/repos/${owner}/${repo}/actions/workflows/seo-crawler-worker.yml/dispatches`,
      {
        method: 'POST',
        headers: {
          Accept: 'application/vnd.github+json',
          Authorization: `Bearer ${token}`,
          'User-Agent': 'Yesode-Search-Intelligence',
          'X-GitHub-Api-Version': '2022-11-28',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          ref: process.env.SEO_WORKER_REF?.trim() || 'main',
          inputs: { run_id: String(runId) },
        }),
      },
    );
    if (!res.ok) {
      return { dispatched: false, error: `GitHub dispatch HTTP ${res.status}` };
    }
    return { dispatched: true, error: null };
  } catch (err) {
    return { dispatched: false, error: err instanceof Error ? err.message : String(err) };
  }
}

function hasVerificationMetaTag(html: string, token: string): boolean {
  const escaped = token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const p1 = new RegExp(
    `<meta[^>]*name=["']yesode-site-verification["'][^>]*content=["']${escaped}["'][^>]*>`,
    'i',
  );
  const p2 = new RegExp(
    `<meta[^>]*content=["']${escaped}["'][^>]*name=["']yesode-site-verification["'][^>]*>`,
    'i',
  );
  return p1.test(html) || p2.test(html);
}

export async function handleSeoApiRequest(
  req: VercelRequest,
  res: VercelResponse,
  injectedSql?: InternalSqlRunner,
  injectedActor?: { id: number; email: string },
  injectedGithubAdapter?: GithubIssuePort,
  injectedFetcherOptions?: HttpFetcherOptions,
) {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('X-Content-Type-Options', 'nosniff');

  if (!AdminHostGuard.isAllowed(req)) {
    return res.status(403).json({ error: 'Administrative endpoint restricted to Console host.' });
  }
  if (!AdminCookieSessionManager.verifyOriginForMutation(req) || !AdminHostGuard.isCsrfSafe(req)) {
    return res.status(403).json({ error: 'Invalid request origin (CSRF protection).' });
  }

  let actor = injectedActor;
  if (!actor) {
    const runtime = getObservatoryRuntime();
    await runtime.ensureSchemaReady();
    const authCheck = await AdminCookieSessionManager.isAuthenticatedRequest(
      req,
      runtime.storage,
      runtime.buffer,
    );
    if (!authCheck.authenticated || !authCheck.adminId) {
      return res.status(401).json({ code: 'TOKEN_EXPIRED', error: 'Unauthorized.' });
    }
    actor = {
      id: authCheck.adminId,
      email: authCheck.email || authCheck.username || 'admin@yesode.com',
    };
  }

  const sql = injectedSql || createNeonSqlRunner();
  await ensureSeoSchema(sql);

  const repo = new SeoRepository(sql);
  const auditService = new SeoAuditService(sql);
  const action = String(req.query.action || 'overview');
  const body = parseJsonBody(req);

  try {
    const role = await AuthorizationGuard.resolveUserRole(sql, actor.id);

    if (action === 'customer-access' && (req.method === 'GET' || req.method === 'POST')) {
      await AuthorizationGuard.requireRole(sql, actor.id, 'admin');
      try {
        if (req.method === 'GET') {
          const rawLimit = Number(req.query.limit ?? 50);
          const rawOffset = Number(req.query.offset ?? 0);
          const limit = Number.isSafeInteger(rawLimit) && rawLimit > 0 ? Math.min(rawLimit, 100) : 50;
          const offset = Number.isSafeInteger(rawOffset) && rawOffset >= 0 ? rawOffset : 0;

          const companies = await sql.query(
            `SELECT c.id, c.name, COALESCE(a.enabled, FALSE) AS enabled,
                    COALESCE(e.plan_tier, 'starter') AS plan_tier,
                    COALESCE(e.max_projects, 1) AS max_projects,
                    COALESCE(e.monthly_audit_limit, 4) AS monthly_audit_limit,
                    COALESCE(e.max_pages_per_audit, 250) AS max_pages_per_audit,
                    COALESCE(e.audits_used_current_period, 0) AS audits_used_current_period
             FROM internal_os.companies c
             LEFT JOIN client_portal.search_access a ON a.company_id = c.id
             LEFT JOIN client_portal.search_entitlements e ON e.company_id = c.id
             ORDER BY c.id DESC
             LIMIT $1 OFFSET $2`,
            [limit, offset],
          ).catch(async () => {
            return sql.query(
              `SELECT c.id, c.name, COALESCE(a.enabled, FALSE) AS enabled
               FROM internal_os.companies c
               LEFT JOIN client_portal.search_access a ON a.company_id = c.id
               ORDER BY c.id DESC
               LIMIT $1 OFFSET $2`,
              [limit, offset],
            );
          });
          const grants = await sql.query(
            `SELECT g.company_id, g.property_id, g.granted_at, p.name AS property_name, p.base_url
             FROM client_portal.search_property_grants g
             JOIN seo_intelligence.seo_properties p ON p.id = g.property_id
             ORDER BY g.property_id ASC
             LIMIT $1 OFFSET $2`,
            [limit, offset],
          );
          const eligibleProperties = await sql.query(
            `SELECT id, name, base_url, verification_status, default_access_policy
             FROM seo_intelligence.seo_properties
             WHERE verification_status IN ('verified_owner', 'verified_dns', 'verified_meta')
               AND default_access_policy = 'public'
             ORDER BY id DESC
             LIMIT 100`,
          );
          const history = await sql.query(
            `SELECT id, actor_email, entity_id, action, summary_json, created_at
             FROM internal_os.audit_logs
             WHERE entity_type = 'search_access'
             ORDER BY id DESC
             LIMIT 30`,
          );
          return res.status(200).json({
            companies,
            grants,
            eligibleProperties,
            history,
            limit,
            offset,
          });
        }

        const companyId = Number(body.companyId);
        if (!Number.isSafeInteger(companyId) || companyId <= 0) {
          return res.status(400).json({ error: 'Invalid company.' });
        }

        const companyRows = await sql.query(
          `SELECT id FROM internal_os.companies WHERE id = $1 LIMIT 1`,
          [companyId],
        );
        if (companyRows.length === 0) {
          return res.status(404).json({ error: 'Company not found.' });
        }

        const operation = String(body.operation || '').trim();
        let auditSummary: Record<string, unknown> = { propertyId: null };

        if (operation === 'enable' || operation === 'disable') {
          await sql.query(
            `INSERT INTO client_portal.search_access(company_id, enabled, updated_at)
             VALUES ($1, $2, NOW())
             ON CONFLICT(company_id) DO UPDATE SET enabled = EXCLUDED.enabled, updated_at = NOW()`,
            [companyId, operation === 'enable'],
          );
        } else if (operation === 'set-entitlement') {
          const planTier = String(body.planTier || 'starter');
          if (!['starter', 'growth', 'enterprise'].includes(planTier)) {
            return res.status(400).json({ error: 'Invalid planTier.' });
          }
          const maxProjects = Number(body.maxProjects ?? 1);
          const monthlyAuditLimit = Number(body.monthlyAuditLimit ?? 4);
          const maxPagesPerAudit = Number(body.maxPagesPerAudit ?? 250);
          if (
            !Number.isSafeInteger(maxProjects) || maxProjects < 1 || maxProjects > 100 ||
            !Number.isSafeInteger(monthlyAuditLimit) || monthlyAuditLimit < 0 || monthlyAuditLimit > 500 ||
            !Number.isSafeInteger(maxPagesPerAudit) || maxPagesPerAudit < 1 || maxPagesPerAudit > 10000
          ) {
            return res.status(400).json({ error: 'Invalid entitlement limits.' });
          }
          await sql.query(
            `INSERT INTO client_portal.search_access(company_id, enabled, updated_at)
             VALUES ($1, FALSE, NOW())
             ON CONFLICT(company_id) DO NOTHING`,
            [companyId],
          );
          await sql.query(
            `INSERT INTO client_portal.search_entitlements
               (company_id, plan_tier, max_projects, monthly_audit_limit, max_pages_per_audit, updated_at)
             VALUES ($1, $2, $3, $4, $5, NOW())
             ON CONFLICT(company_id) DO UPDATE SET
               plan_tier = EXCLUDED.plan_tier,
               max_projects = EXCLUDED.max_projects,
               monthly_audit_limit = EXCLUDED.monthly_audit_limit,
               max_pages_per_audit = EXCLUDED.max_pages_per_audit,
               updated_at = NOW()`,
            [companyId, planTier, maxProjects, monthlyAuditLimit, maxPagesPerAudit],
          );
          auditSummary = { planTier, maxProjects, monthlyAuditLimit, maxPagesPerAudit };
        } else if (operation === 'grant' || operation === 'revoke') {
          const propertyId = Number(body.propertyId);
          if (!Number.isSafeInteger(propertyId) || propertyId <= 0) {
            return res.status(400).json({ error: 'Invalid property.' });
          }
          auditSummary = { propertyId };

          if (operation === 'grant') {
            const propRows = await sql.query(
              `SELECT id FROM seo_intelligence.seo_properties WHERE id = $1 LIMIT 1`,
              [propertyId],
            );
            if (propRows.length === 0) {
              return res.status(404).json({ error: 'Property not found.' });
            }

            const rows = await sql.query(
              `INSERT INTO client_portal.search_property_grants(property_id, company_id)
               SELECT p.id, a.company_id
               FROM seo_intelligence.seo_properties p
               CROSS JOIN client_portal.search_access a
               WHERE p.id = $1
                 AND a.company_id = $2
                 AND a.enabled = TRUE
                 AND p.verification_status IN ('verified_owner', 'verified_dns', 'verified_meta')
                 AND p.default_access_policy = 'public'
               ON CONFLICT(property_id) DO NOTHING
               RETURNING property_id`,
              [propertyId, companyId],
            );
            if (!rows.length) {
              return res.status(409).json({
                error: 'Property already assigned, not verified/public, or company disabled.',
              });
            }
          } else {
            const deleted = await sql.query(
              `DELETE FROM client_portal.search_property_grants
               WHERE property_id = $1 AND company_id = $2
               RETURNING property_id`,
              [propertyId, companyId],
            );
            if (!deleted.length) {
              return res.status(404).json({ error: 'Property grant not found for this company.' });
            }
          }
        } else {
          return res.status(400).json({ error: 'Invalid operation.' });
        }

        await AuditLogService.record(sql, {
          actorUserId: actor.id,
          actorEmail: actor.email,
          entityType: 'search_access',
          entityId: companyId,
          action: operation,
          summary: auditSummary,
        });
        return res.status(200).json({ ok: true });
      } catch (err) {
        if (isSearchAccessNotProvisionedError(err)) {
          return res.status(503).json({ error: 'Search access tables are not provisioned.' });
        }
        throw err;
      }
    }

    if (action === 'overview' && req.method === 'GET') {
      await AuthorizationGuard.requireRole(sql, actor.id, 'viewer');
      let properties = await repo.listProperties();
      if (properties.length === 0) {
        await repo.seedDefaultYesodeProperties();
        properties = await repo.listProperties();
      }
      const runs = await sql.query(
        `SELECT id, property_id, mode, status, pages_discovered, pages_crawled, pages_failed,
                dispatch_status, dispatch_error, worker_heartbeat_at, created_at, finished_at
         FROM seo_intelligence.seo_crawl_runs
         ORDER BY id DESC
         LIMIT 50`,
      );
      const latestCompleted = runs.find(
        (r) => String(r.status) === 'completed' || String(r.status) === 'completed_with_errors',
      );
      const openCounts = { error: 0, warning: 0, opportunity: 0 };
      if (latestCompleted) {
        const countsRows = await sql.query(
          `SELECT classification, COUNT(*)::int AS total
           FROM seo_intelligence.seo_issue_occurrences
           WHERE crawl_run_id = $1
           GROUP BY classification`,
          [Number(latestCompleted.id)],
        );
        for (const r of countsRows) {
          const cls = String(r.classification) as keyof typeof openCounts;
          if (cls in openCounts) openCounts[cls] = Number(r.total);
        }
      }
      const verifiedRows = await sql.query(
        `SELECT COUNT(*)::int AS total FROM seo_intelligence.seo_tasks WHERE status = 'verified'`,
      );
      return res.status(200).json({
        ok: true,
        role,
        dimensions: SEO_DIMENSIONS,
        properties,
        recentRuns: runs,
        openCounts,
        verifiedTasksCount: Number(verifiedRows[0]?.total || 0),
      });
    }

    if (action === 'properties' && req.method === 'GET') {
      await AuthorizationGuard.requireRole(sql, actor.id, 'viewer');
      return res.status(200).json({ ok: true, items: await repo.listProperties() });
    }

    if (action === 'properties' && req.method === 'POST') {
      await AuthorizationGuard.requireRole(sql, actor.id, 'admin');
      const name = String(body.name || '').trim();
      const baseUrl = String(body.baseUrl || '').trim();
      if (!name || !baseUrl) {
        return res.status(400).json({ error: 'name and baseUrl are required.' });
      }
      const safeUrl = injectedFetcherOptions?.validateTarget
        ? (await injectedFetcherOptions.validateTarget(baseUrl)).url
        : assertStaticUrlSafe(baseUrl);

      const crawlConfigJson =
        body.crawlConfigJson && typeof body.crawlConfigJson === 'object'
          ? body.crawlConfigJson
          : {};
      const ownDomain = isOwnYesodeDomain(safeUrl.origin);
      const verificationStatus = ownDomain ? 'verified_owner' : 'pending';
      const verificationToken = ownDomain
        ? null
        : `yesode-verify-${crypto.randomBytes(12).toString('hex')}`;
      const rows = await sql.query(
        `INSERT INTO seo_intelligence.seo_properties
           (group_key, name, base_url, default_access_policy, default_expected_indexation, verification_status, verification_token, crawl_config_json)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb)
         RETURNING id`,
        [
          String(body.groupKey || 'external'),
          name,
          safeUrl.origin,
          String(body.defaultAccessPolicy || 'public'),
          String(body.defaultExpectedIndexation || 'indexable'),
          verificationStatus,
          verificationToken,
          JSON.stringify(crawlConfigJson),
        ],
      );
      const propertyId = Number(rows[0].id);
      await AuditLogService.record(sql, {
        actorUserId: actor.id,
        actorEmail: actor.email,
        entityType: 'seo_property',
        entityId: String(propertyId),
        action: 'create',
        summary: { name, baseUrl: safeUrl.origin, verificationStatus },
      });
      return res.status(201).json({
        ok: true,
        id: propertyId,
        baseUrl: safeUrl.origin,
        verificationStatus,
        verificationToken,
      });
    }

    if (action === 'property-verify' && req.method === 'POST') {
      const propertyId = Number(body.propertyId);
      const method = String(body.method || 'owner_override');
      if (!Number.isInteger(propertyId) || propertyId <= 0) {
        return res.status(400).json({ error: 'Valid propertyId is required.' });
      }
      const propRows = await sql.query(
        `SELECT id, base_url, verification_status, verification_token
         FROM seo_intelligence.seo_properties WHERE id = $1 LIMIT 1`,
        [propertyId],
      );
      if (!propRows[0]) {
        return res.status(404).json({ error: 'Property not found.' });
      }
      const baseUrl = String(propRows[0].base_url);
      const token = String(propRows[0].verification_token || '');

      let nextStatus = '';
      if (method === 'owner_override') {
        await AuthorizationGuard.requireRole(sql, actor.id, 'owner');
        nextStatus = 'verified_owner';
      } else if (method === 'meta_tag') {
        await AuthorizationGuard.requireRole(sql, actor.id, 'admin');
        if (!token) return res.status(400).json({ error: 'Verification token not present.' });
        const fetched = await fetchWithSsrfAndRedirects(baseUrl, {
          ...injectedFetcherOptions,
          maxRedirects: 5,
        });
        if (!isSameVerificationDomain(baseUrl, fetched.finalUrl)) {
          return res.status(422).json({
            error: `Verification redirect landed on unauthorized origin ${fetched.finalUrl}.`,
          });
        }
        if (!hasVerificationMetaTag(fetched.body, token)) {
          return res.status(422).json({
            error: `Meta tag yesode-site-verification with token "${token}" not found on ${baseUrl}.`,
          });
        }
        nextStatus = 'verified_meta';
      } else if (method === 'dns_txt') {
        await AuthorizationGuard.requireRole(sql, actor.id, 'admin');
        if (!token) return res.status(400).json({ error: 'Verification token not present.' });
        const hostname = new URL(baseUrl).hostname;
        const records = await dns.resolveTxt(hostname).catch(() => [] as string[][]);
        const expectedPrefixed = `yesode-site-verification=${token}`;
        const found = records.some((chunks) => {
          const recordValue = chunks.join('').trim();
          return recordValue === token || recordValue === expectedPrefixed;
        });
        if (!found) {
          return res.status(422).json({
            error: `Exact TXT record "${token}" not found for ${hostname}.`,
          });
        }
        nextStatus = 'verified_dns';
      } else {
        return res.status(400).json({ error: 'Unsupported verification method.' });
      }

      await sql.query(
        `UPDATE seo_intelligence.seo_properties
         SET verification_status = $2, updated_at = NOW()
         WHERE id = $1`,
        [propertyId, nextStatus],
      );
      await AuditLogService.record(sql, {
        actorUserId: actor.id,
        actorEmail: actor.email,
        entityType: 'seo_property',
        entityId: String(propertyId),
        action: 'verify_domain',
        summary: { method, verificationStatus: nextStatus },
      });
      return res.status(200).json({ ok: true, verificationStatus: nextStatus });
    }

    if (action === 'properties' && req.method === 'PATCH') {
      await AuthorizationGuard.requireRole(sql, actor.id, 'admin');
      const propertyId = Number(body.id);
      if (!Number.isInteger(propertyId) || propertyId <= 0) {
        return res.status(400).json({ error: 'Valid property id is required.' });
      }
      await sql.query(
        `UPDATE seo_intelligence.seo_properties
         SET name = COALESCE($2, name),
             group_key = COALESCE($3, group_key),
             default_access_policy = COALESCE($4, default_access_policy),
             default_expected_indexation = COALESCE($5, default_expected_indexation),
             crawl_config_json = COALESCE($6::jsonb, crawl_config_json),
             updated_at = NOW()
         WHERE id = $1`,
        [
          propertyId,
          body.name ? String(body.name).trim() : null,
          body.groupKey ? String(body.groupKey).trim() : null,
          body.defaultAccessPolicy ? String(body.defaultAccessPolicy) : null,
          body.defaultExpectedIndexation ? String(body.defaultExpectedIndexation) : null,
          body.crawlConfigJson ? JSON.stringify(body.crawlConfigJson) : null,
        ],
      );
      await AuditLogService.record(sql, {
        actorUserId: actor.id,
        actorEmail: actor.email,
        entityType: 'seo_property',
        entityId: String(propertyId),
        action: 'update',
        summary: { name: body.name, groupKey: body.groupKey },
      });
      return res.status(200).json({ ok: true });
    }

    if (action === 'properties' && req.method === 'DELETE') {
      await AuthorizationGuard.requireRole(sql, actor.id, 'admin');
      const propertyId = Number(body.id || req.query.id);
      if (!Number.isInteger(propertyId) || propertyId <= 0) {
        return res.status(400).json({ error: 'Valid property id is required.' });
      }
      await sql.query(`DELETE FROM seo_intelligence.seo_properties WHERE id = $1`, [propertyId]);
      await AuditLogService.record(sql, {
        actorUserId: actor.id,
        actorEmail: actor.email,
        entityType: 'seo_property',
        entityId: String(propertyId),
        action: 'delete',
        summary: {},
      });
      return res.status(200).json({ ok: true });
    }

    if (action === 'crawls' && req.method === 'POST') {
      await AuthorizationGuard.requireRole(sql, actor.id, 'member');
      const propertyId = Number(body.propertyId);
      if (!Number.isInteger(propertyId) || propertyId <= 0) {
        return res.status(400).json({ error: 'Valid propertyId is required.' });
      }
      const propRows = await sql.query(
        `SELECT id, base_url, verification_status FROM seo_intelligence.seo_properties WHERE id = $1 LIMIT 1`,
        [propertyId],
      );
      if (!propRows[0]) {
        return res.status(404).json({ error: 'Property not found.' });
      }
      if (String(propRows[0].verification_status) === 'pending') {
        return res.status(403).json({
          code: 'DOMAIN_VERIFICATION_REQUIRED',
          error: 'Domain verification required before crawling external property.',
        });
      }
      const baseUrl = String(propRows[0].base_url);
      const mode: 'http_only' | 'http_plus_js' =
        body.mode === 'http_plus_js' ? 'http_plus_js' : 'http_only';

      if (mode === 'http_plus_js' && !process.env.SEO_EGRESS_PROXY_URL?.trim()) {
        return res.status(400).json({
          error:
            'Playwright rendering requires SEO_EGRESS_PROXY_URL configured (fail-closed SSRF policy).',
        });
      }

      const maxPages = Math.min(1000, Math.max(1, Number(body.maxPages) || 250));

      const runId = await repo.enqueueCrawlRun({
        propertyId,
        mode,
        maxPages,
        seedUrls: [baseUrl],
      });

      const dispatchResult = await dispatchGithubWorkerWorkflow(runId);
      const dispatchStatus = dispatchResult.dispatched ? 'dispatched' : 'failed';
      await sql.query(
        `UPDATE seo_intelligence.seo_crawl_runs
         SET dispatch_status = $2, dispatch_error = $3
         WHERE id = $1`,
        [runId, dispatchStatus, dispatchResult.error],
      );

      await AuditLogService.record(sql, {
        actorUserId: actor.id,
        actorEmail: actor.email,
        entityType: 'seo_crawl_run',
        entityId: String(runId),
        action: 'enqueue',
        summary: { propertyId, maxPages, mode, dispatchStatus },
      });

      return res.status(202).json({
        ok: true,
        runId,
        executedNow: false,
        workerDispatched: dispatchResult.dispatched,
        dispatchStatus,
        dispatchError: dispatchResult.error,
      });
    }

    if (action === 'crawl-dispatch' && req.method === 'POST') {
      await AuthorizationGuard.requireRole(sql, actor.id, 'member');
      const runId = Number(body.runId);
      if (!Number.isInteger(runId) || runId <= 0) {
        return res.status(400).json({ error: 'Valid runId is required.' });
      }
      const runRows = await sql.query(
        `SELECT id, status FROM seo_intelligence.seo_crawl_runs WHERE id = $1 LIMIT 1`,
        [runId],
      );
      if (!runRows[0]) return res.status(404).json({ error: 'Crawl run not found.' });
      if (!['queued', 'paused'].includes(String(runRows[0].status))) {
        return res.status(409).json({ error: 'Only queued or paused runs can be dispatched.' });
      }
      const dispatchResult = await dispatchGithubWorkerWorkflow(runId);
      const dispatchStatus = dispatchResult.dispatched ? 'dispatched' : 'failed';
      await sql.query(
        `UPDATE seo_intelligence.seo_crawl_runs
         SET dispatch_status = $2, dispatch_error = $3
         WHERE id = $1`,
        [runId, dispatchStatus, dispatchResult.error],
      );
      return res.status(202).json({
        ok: true,
        runId,
        workerDispatched: dispatchResult.dispatched,
        dispatchStatus,
        dispatchError: dispatchResult.error,
      });
    }

    if (action === 'url-probe' && req.method === 'POST') {
      await AuthorizationGuard.requireRole(sql, actor.id, 'member');
      const propertyId = Number(body.propertyId);
      const targetUrl = String(body.url || '').trim();
      if (!Number.isInteger(propertyId) || !targetUrl) {
        return res.status(400).json({ error: 'propertyId and url are required.' });
      }
      const propRows = await sql.query(
        `SELECT id, base_url, verification_status FROM seo_intelligence.seo_properties WHERE id = $1 LIMIT 1`,
        [propertyId],
      );
      if (!propRows[0]) return res.status(404).json({ error: 'Property not found.' });
      if (String(propRows[0].verification_status) === 'pending') {
        return res.status(403).json({
          code: 'DOMAIN_VERIFICATION_REQUIRED',
          error: 'Domain verification required before probing external property.',
        });
      }
      let parsedTarget: URL;
      try {
        parsedTarget = injectedFetcherOptions?.validateTarget
          ? (await injectedFetcherOptions.validateTarget(targetUrl)).url
          : assertStaticUrlSafe(targetUrl);
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        const lower = msg.toLowerCase();
        if (lower.includes('ssrf') || lower.includes('private') || lower.includes('loopback')) {
          throw new HttpDomainError(400, 'SSRF_BLOCKED', msg);
        }
        throw new HttpDomainError(400, 'INVALID_URL', msg);
      }

      if (parsedTarget.origin !== new URL(String(propRows[0].base_url)).origin) {
        throw new HttpDomainError(
          400,
          'PROBE_ORIGIN_MISMATCH',
          'Probe URL must belong to the property origin.',
        );
      }

      let fetched: Awaited<ReturnType<typeof fetchWithSsrfAndRedirects>>;
      try {
        fetched = await fetchWithSsrfAndRedirects(parsedTarget.toString(), {
          ...injectedFetcherOptions,
          maxRedirects: 5,
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        const lower = msg.toLowerCase();
        if (lower.includes('ssrf') || lower.includes('private') || lower.includes('blocked')) {
          throw new HttpDomainError(400, 'SSRF_BLOCKED', msg);
        }
        if (lower.includes('abort') || lower.includes('timeout') || lower.includes('etimedout')) {
          throw new HttpDomainError(504, 'PROBE_TIMEOUT', msg);
        }
        if (lower.includes('enotfound') || lower.includes('dns')) {
          throw new HttpDomainError(502, 'PROBE_DNS_FAILED', msg);
        }
        throw new HttpDomainError(502, 'PROBE_CONNECTION_FAILED', msg);
      }
      return res.status(200).json({
        ok: true,
        probe: {
          requestedUrl: parsedTarget.toString(),
          finalUrl: fetched.finalUrl,
          httpStatus: fetched.status,
          redirectChain: fetched.redirectChain,
          contentType: fetched.headers['content-type'] || null,
          xRobotsTag: fetched.headers['x-robots-tag'] || null,
        },
      });
    }

    if (action === 'snapshots-purge' && req.method === 'POST') {
      await AuthorizationGuard.requireRole(sql, actor.id, 'admin');
      const propertyId = Number(body.propertyId);
      const retentionDays = Math.min(3650, Math.max(1, Number(body.retentionDays) || 90));
      if (!Number.isInteger(propertyId) || propertyId <= 0) {
        return res.status(400).json({ error: 'Valid propertyId is required.' });
      }
      const purgedCount = await purgeExpiredSnapshots(
        sql,
        resolveSnapshotStorageFromEnv(),
        propertyId,
        retentionDays,
      );
      await AuditLogService.record(sql, {
        actorUserId: actor.id,
        actorEmail: actor.email,
        entityType: 'seo_property',
        entityId: String(propertyId),
        action: 'purge_snapshots',
        summary: { retentionDays, purgedCount },
      });
      return res.status(200).json({ ok: true, purgedCount });
    }

    if (action === 'crawl-cancel' && req.method === 'POST') {
      await AuthorizationGuard.requireRole(sql, actor.id, 'member');
      const runId = Number(body.runId);
      if (!Number.isInteger(runId) || runId <= 0) {
        return res.status(400).json({ error: 'Valid runId is required.' });
      }
      await sql.query(
        `UPDATE seo_intelligence.seo_crawl_runs
         SET status = 'cancelled', finished_at = NOW()
         WHERE id = $1 AND status IN ('queued', 'running', 'paused')`,
        [runId],
      );
      return res.status(200).json({ ok: true });
    }

    if (action === 'audit-summary' && req.method === 'GET') {
      await AuthorizationGuard.requireRole(sql, actor.id, 'viewer');
      const runId = Number(req.query.runId);
      if (!Number.isInteger(runId) || runId <= 0) {
        return res.status(400).json({ error: 'Valid runId is required.' });
      }
      const occurrences = await sql.query(
        `SELECT o.id, o.issue_code, o.classification, o.severity, o.found_value, o.expected_value,
                o.fingerprint, o.first_detected_run_id, p.id AS page_id, p.normalized_url,
                i.title, i.why_it_matters, i.remediation_guide
         FROM seo_intelligence.seo_issue_occurrences o
         JOIN seo_intelligence.seo_issues i ON i.code = o.issue_code
         LEFT JOIN seo_intelligence.seo_pages p ON p.id = o.page_id
         WHERE o.crawl_run_id = $1
         ORDER BY o.classification ASC, o.severity ASC`,
        [runId],
      );
      const diff = await auditService.computeRunDiff(runId);
      const recommendations = await sql.query(
        `SELECT r.* FROM seo_intelligence.seo_recommendations r
         WHERE r.crawl_run_id = $1
         ORDER BY r.priority_score DESC, r.id DESC
         LIMIT 50`,
        [runId],
      );
      return res.status(200).json({ ok: true, runId, diff, occurrences, recommendations });
    }

    if (action === 'pages' && req.method === 'GET') {
      await AuthorizationGuard.requireRole(sql, actor.id, 'viewer');
      const runId = Number(req.query.runId);
      if (!Number.isInteger(runId) || runId <= 0) {
        return res.status(400).json({ error: 'Valid runId is required.' });
      }
      const pages = await sql.query(
        `SELECT s.id AS snapshot_id, s.page_id, p.normalized_url, p.is_orphan,
                s.http_status, s.final_url, s.title, s.meta_description, s.canonical_url,
                s.html_word_count, s.dom_word_count, s.html_dom_diff_score,
                s.internal_links_count, s.external_links_count, s.raw_snapshot_uri
         FROM seo_intelligence.seo_page_snapshots s
         JOIN seo_intelligence.seo_pages p ON p.id = s.page_id
         WHERE s.crawl_run_id = $1
         ORDER BY p.normalized_url ASC`,
        [runId],
      );
      return res.status(200).json({ ok: true, runId, pages });
    }

    if (action === 'page-detail' && req.method === 'GET') {
      await AuthorizationGuard.requireRole(sql, actor.id, 'viewer');
      const runId = Number(req.query.runId);
      const pageId = Number(req.query.pageId);
      if (!Number.isInteger(runId) || !Number.isInteger(pageId)) {
        return res.status(400).json({ error: 'Valid runId and pageId are required.' });
      }
      const snapRows = await sql.query(
        `SELECT s.*, p.normalized_url, p.is_orphan
         FROM seo_intelligence.seo_page_snapshots s
         JOIN seo_intelligence.seo_pages p ON p.id = s.page_id
         WHERE s.crawl_run_id = $1 AND s.page_id = $2
         LIMIT 1`,
        [runId, pageId],
      );
      if (!snapRows[0]) return res.status(404).json({ error: 'Page snapshot not found.' });
      const occs = await sql.query(
        `SELECT o.*, i.title, i.why_it_matters, i.remediation_guide
         FROM seo_intelligence.seo_issue_occurrences o
         JOIN seo_intelligence.seo_issues i ON i.code = o.issue_code
         WHERE o.crawl_run_id = $1 AND o.page_id = $2`,
        [runId, pageId],
      );
      return res.status(200).json({ ok: true, snapshot: snapRows[0], occurrences: occs });
    }

    if (action === 'snapshot' && req.method === 'GET') {
      await AuthorizationGuard.requireRole(sql, actor.id, 'viewer');
      const snapshotId = Number(req.query.snapshotId);
      if (!Number.isInteger(snapshotId) || snapshotId <= 0) {
        return res.status(400).json({ error: 'Valid snapshotId is required.' });
      }
      const rows = await sql.query(
        `SELECT raw_snapshot_uri FROM seo_intelligence.seo_page_snapshots WHERE id = $1 LIMIT 1`,
        [snapshotId],
      );
      const uri = rows[0]?.raw_snapshot_uri ? String(rows[0].raw_snapshot_uri) : '';
      if (!uri) return res.status(404).json({ error: 'Snapshot object not found.' });

      await AuditLogService.record(sql, {
        actorUserId: actor.id,
        actorEmail: actor.email,
        entityType: 'seo_page_snapshot',
        entityId: String(snapshotId),
        action: 'download',
        summary: { uri },
      });

      const rawJson = await resolveSnapshotStorageFromEnv().getSnapshotJson(uri);
      if (!rawJson) return res.status(404).json({ error: 'Snapshot expired or deleted.' });
      return res.status(200).json({ ok: true, snapshot: JSON.parse(rawJson) });
    }

    if (action === 'tasks' && req.method === 'GET') {
      await AuthorizationGuard.requireRole(sql, actor.id, 'viewer');
      const tasks = await sql.query(
        `SELECT t.*, p.name AS property_name, p.base_url
         FROM seo_intelligence.seo_tasks t
         JOIN seo_intelligence.seo_properties p ON p.id = t.property_id
         ORDER BY t.id DESC
         LIMIT 100`,
      );
      return res.status(200).json({ ok: true, tasks });
    }

    if (action === 'tasks' && req.method === 'POST') {
      await AuthorizationGuard.requireRole(sql, actor.id, 'member');
      const propertyId = Number(body.propertyId);
      const title = String(body.title || '').trim();
      if (!Number.isInteger(propertyId) || !title) {
        return res.status(400).json({ error: 'propertyId and title are required.' });
      }
      const taskScope = body.taskScope === 'global' ? 'global' : 'url_backed';
      const fingerprints = Array.isArray(body.fingerprints)
        ? body.fingerprints.map(String).filter(Boolean)
        : [];
      const affectedUrls = Array.isArray(body.affectedUrls)
        ? body.affectedUrls.map(String).filter(Boolean)
        : [];
      if (taskScope !== 'global' && (affectedUrls.length === 0 || fingerprints.length === 0)) {
        return res.status(400).json({
          error: 'Url-backed tasks require at least one affectedUrl and one fingerprint (or set taskScope="global").',
        });
      }
      const rows = await sql.query(
        `INSERT INTO seo_intelligence.seo_tasks
           (property_id, recommendation_id, title, status, task_scope, affected_fingerprints_json, affected_urls_json, assignee_user_id)
         VALUES ($1, $2, $3, 'triaged', $4, $5::jsonb, $6::jsonb, $7)
         RETURNING id`,
        [
          propertyId,
          body.recommendationId ? Number(body.recommendationId) : null,
          title,
          taskScope,
          JSON.stringify(fingerprints),
          JSON.stringify(affectedUrls),
          body.assigneeUserId ? Number(body.assigneeUserId) : actor.id,
        ],
      );
      const taskId = Number(rows[0].id);
      await AuditLogService.record(sql, {
        actorUserId: actor.id,
        actorEmail: actor.email,
        entityType: 'seo_task',
        entityId: String(taskId),
        action: 'create',
        summary: { propertyId, title, taskScope, urlsCount: affectedUrls.length },
      });
      return res.status(201).json({ ok: true, id: taskId });
    }

    if (action === 'tasks' && req.method === 'PATCH') {
      await AuthorizationGuard.requireRole(sql, actor.id, 'member');
      const taskId = Number(body.id);
      const nextStatus = String(body.status || '') as SeoTaskStatus;
      const allowedStatuses: SeoTaskStatus[] = [
        'detected',
        'triaged',
        'planned',
        'in_progress',
        'fixed',
        'verified',
        'reopened',
      ];
      if (!Number.isInteger(taskId) || !allowedStatuses.includes(nextStatus)) {
        return res.status(400).json({ error: 'Valid task id and status are required.' });
      }
      if (nextStatus === 'verified') {
        return res.status(400).json({
          error: 'Status "verified" can only be set automatically by a full-coverage verification crawl.',
        });
      }
      const taskRows = await sql.query(
        `SELECT id, status FROM seo_intelligence.seo_tasks WHERE id = $1 LIMIT 1`,
        [taskId],
      );
      if (!taskRows[0]) {
        return res.status(404).json({ error: 'Task not found.' });
      }
      const currentStatus = String(taskRows[0].status) as SeoTaskStatus;
      if (!isManualTaskTransitionAllowed(currentStatus, nextStatus)) {
        return res.status(409).json({
          error: `Invalid task transition from "${currentStatus}" to "${nextStatus}".`,
        });
      }
      await sql.query(
        `UPDATE seo_intelligence.seo_tasks
         SET status = $2, updated_at = NOW()
         WHERE id = $1`,
        [taskId, nextStatus],
      );
      await AuditLogService.record(sql, {
        actorUserId: actor.id,
        actorEmail: actor.email,
        entityType: 'seo_task',
        entityId: String(taskId),
        action: 'status_change',
        summary: { from: currentStatus, status: nextStatus },
      });
      return res.status(200).json({ ok: true });
    }

    if (action === 'task-github-issue' && req.method === 'POST') {
      await AuthorizationGuard.requireRole(sql, actor.id, 'member');
      const taskId = Number(body.taskId);
      const ownerRepo = String(body.ownerRepo || 'YesodeDF/Yesode').trim();
      if (!Number.isInteger(taskId) || taskId <= 0) {
        return res.status(400).json({ error: 'Valid taskId is required.' });
      }
      const taskRows = await sql.query(
        `SELECT t.*, p.name AS property_name, p.base_url
         FROM seo_intelligence.seo_tasks t
         JOIN seo_intelligence.seo_properties p ON p.id = t.property_id
         WHERE t.id = $1 LIMIT 1`,
        [taskId],
      );
      if (!taskRows[0]) return res.status(404).json({ error: 'Task not found.' });
      const task = taskRows[0];

      let token = process.env.SEO_GITHUB_TOKEN?.trim() || '';
      if (!token) {
        const intRows = await sql.query(
          `SELECT encrypted_credentials FROM seo_intelligence.seo_integrations
           WHERE property_id = $1 AND provider = 'github' AND status = 'active' LIMIT 1`,
          [Number(task.property_id)],
        );
        if (intRows[0]?.encrypted_credentials) {
          token = IntegrationSecretCipher.decrypt(String(intRows[0].encrypted_credentials));
        }
      }
      if (!token && !injectedGithubAdapter) {
        return res.status(400).json({ error: 'GitHub integration token not configured.' });
      }

      const adapter = injectedGithubAdapter || new GithubIssueRestAdapter();
      const affectedUrls = (task.affected_urls_json as string[]) || [];
      const created = await adapter.createIssue({
        ownerRepo,
        token: token || 'injected',
        title: `[SEO] ${String(task.title)}`,
        body: formatSeoTaskIssueBody({
          taskId,
          propertyName: String(task.property_name),
          baseUrl: String(task.base_url),
          affectedUrls,
          evidenceSummary: String(
            body.evidenceSummary || 'Ocorrência detectada pela auditoria determinística Yesode.',
          ),
        }),
      });

      await sql.query(
        `UPDATE seo_intelligence.seo_tasks SET github_issue_url = $2, updated_at = NOW() WHERE id = $1`,
        [taskId, created.issueUrl],
      );
      await AuditLogService.record(sql, {
        actorUserId: actor.id,
        actorEmail: actor.email,
        entityType: 'seo_task',
        entityId: String(taskId),
        action: 'create_github_issue',
        summary: { ownerRepo, issueUrl: created.issueUrl },
      });
      return res.status(201).json({ ok: true, issueUrl: created.issueUrl });
    }

    if (action === 'reports' && req.method === 'POST') {
      await AuthorizationGuard.requireRole(sql, actor.id, 'member');
      const propertyId = Number(body.propertyId);
      const crawlRunId = Number(body.crawlRunId);
      const reportType = (['executive', 'technical', 'diff'].includes(String(body.reportType))
        ? String(body.reportType)
        : 'technical') as 'executive' | 'technical' | 'diff';
      if (!Number.isInteger(propertyId) || !Number.isInteger(crawlRunId)) {
        return res.status(400).json({ error: 'propertyId and crawlRunId are required.' });
      }
      const generated = await auditService.generateReportPayload(propertyId, crawlRunId, reportType);
      return res.status(201).json({ ok: true, ...generated });
    }

    if (action === 'reports' && req.method === 'GET') {
      await AuthorizationGuard.requireRole(sql, actor.id, 'viewer');
      const reports = await sql.query(
        `SELECT r.id, r.property_id, r.crawl_run_id, r.report_type, r.summary_json, r.created_at, p.name AS property_name
         FROM seo_intelligence.seo_reports r
         JOIN seo_intelligence.seo_properties p ON p.id = r.property_id
         ORDER BY r.id DESC
         LIMIT 50`,
      );
      return res.status(200).json({ ok: true, reports });
    }

    if (action === 'geo-visibility' && req.method === 'GET') {
      await AuthorizationGuard.requireRole(sql, actor.id, 'viewer');
      const checks = await sql.query(
        `SELECT id, prompt_key, prompt_text, engine, mentioned_yesode, cited_domain, brand_accurate,
                competitors_cited, sources_cited, notes, checked_by_email, checked_at
         FROM seo_intelligence.geo_visibility_checks
         ORDER BY checked_at DESC, id DESC
         LIMIT 100`,
      );
      return res.status(200).json({ ok: true, checks });
    }

    if (action === 'geo-visibility' && req.method === 'POST') {
      await AuthorizationGuard.requireRole(sql, actor.id, 'member');
      const promptKey = String(body.promptKey || '').trim();
      const promptText = String(body.promptText || '').trim();
      const engine = String(body.engine || 'chatgpt').trim().toLowerCase();
      if (!promptKey || !promptText) {
        return res.status(400).json({ error: 'promptKey and promptText are required.' });
      }
      if (!['chatgpt', 'gemini', 'perplexity', 'google_ai', 'claude'].includes(engine)) {
        return res.status(400).json({ error: 'Invalid AI engine.' });
      }
      const rows = await sql.query(
        `INSERT INTO seo_intelligence.geo_visibility_checks (
           prompt_key, prompt_text, engine, mentioned_yesode, cited_domain, brand_accurate,
           competitors_cited, sources_cited, notes, checked_by_email
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
         RETURNING id, prompt_key, prompt_text, engine, mentioned_yesode, cited_domain, brand_accurate,
                   competitors_cited, sources_cited, notes, checked_by_email, checked_at`,
        [
          promptKey,
          promptText,
          engine,
          Boolean(body.mentionedYesode),
          Boolean(body.citedDomain),
          Boolean(body.brandAccurate),
          String(body.competitorsCited || '').trim(),
          String(body.sourcesCited || '').trim(),
          String(body.notes || '').trim(),
          actor.email,
        ],
      );
      return res.status(201).json({ ok: true, item: rows[0] });
    }

    const geoRepo = new GeoBenchmarkRepository(sql);

    if (action === 'geo-runs' && req.method === 'GET') {
      await AuthorizationGuard.requireRole(sql, actor.id, 'viewer');
      const propertyId = req.query.propertyId ? Number(req.query.propertyId) : undefined;
      const runs = await geoRepo.listRuns(
        propertyId && Number.isInteger(propertyId) ? propertyId : undefined,
      );
      return res.status(200).json({ ok: true, runs });
    }

    if (action === 'geo-runs' && req.method === 'POST') {
      await AuthorizationGuard.requireRole(sql, actor.id, 'member');
      const propertyId = Number(body.propertyId);
      if (!Number.isInteger(propertyId) || propertyId <= 0) {
        return res.status(400).json({ error: 'Valid propertyId is required.' });
      }
      const run = await geoRepo.createRun({
        propertyId,
        title: body.title ? String(body.title) : undefined,
        market: body.market ? String(body.market) : 'BR',
        locale: body.locale ? String(body.locale) : 'pt-BR',
        startedByEmail: actor.email,
      });
      return res.status(201).json({ ok: true, run });
    }

    if (action === 'geo-run-detail' && req.method === 'GET') {
      await AuthorizationGuard.requireRole(sql, actor.id, 'viewer');
      const runId = Number(req.query.runId);
      if (!Number.isInteger(runId) || runId <= 0) {
        return res.status(400).json({ error: 'Valid runId is required.' });
      }
      const detail = await geoRepo.getRunDetail(runId);
      if (!detail) return res.status(404).json({ error: 'GEO benchmark run not found.' });
      return res.status(200).json({ ok: true, ...detail });
    }

    if (action === 'geo-observation' && req.method === 'POST') {
      await AuthorizationGuard.requireRole(sql, actor.id, 'member');
      const runId = Number(body.runId);
      const promptDefinitionId = Number(body.promptDefinitionId);
      const engineSurface = String(body.engineSurface || '') as GeoEngineSurface;
      const collectionStatus = String(body.collectionStatus || 'collected') as GeoCollectionStatus;

      if (!Number.isInteger(runId) || !Number.isInteger(promptDefinitionId)) {
        return res.status(400).json({ error: 'runId and promptDefinitionId are required.' });
      }
      if (!GEO_ENGINE_SURFACES.includes(engineSurface)) {
        return res.status(400).json({ error: 'Invalid engineSurface.' });
      }
      if (!['pending', 'collected', 'no_answer', 'error', 'unavailable'].includes(collectionStatus)) {
        return res.status(400).json({ error: 'Invalid collectionStatus.' });
      }

      const result = await geoRepo.upsertObservation({
        runId,
        promptDefinitionId,
        engineSurface,
        collectionStatus,
        modelVersion: body.modelVersion ? String(body.modelVersion) : undefined,
        mentionedBrand: Boolean(body.mentionedBrand),
        citedDomain: Boolean(body.citedDomain),
        brandAccurate: Boolean(body.brandAccurate),
        mentionPosition: body.mentionPosition != null ? Number(body.mentionPosition) : null,
        answerSummary: body.answerSummary ? String(body.answerSummary) : '',
        competitors: Array.isArray(body.competitors) ? body.competitors.map(String) : [],
        sourceUrls: Array.isArray(body.sourceUrls) ? body.sourceUrls.map(String) : [],
        collectionContext:
          body.collectionContext && typeof body.collectionContext === 'object'
            ? (body.collectionContext as Record<string, unknown>)
            : {},
        collectedByEmail: actor.email,
      });
      return res.status(200).json({ ok: true, ...result });
    }

    if (action === 'geo-run-export' && req.method === 'GET') {
      await AuthorizationGuard.requireRole(sql, actor.id, 'viewer');
      const runId = Number(req.query.runId);
      const format = String(req.query.format || 'json').toLowerCase();
      if (!Number.isInteger(runId) || runId <= 0) {
        return res.status(400).json({ error: 'Valid runId is required.' });
      }
      const detail = await geoRepo.getRunDetail(runId);
      if (!detail) return res.status(404).json({ error: 'GEO benchmark run not found.' });

      if (format === 'csv') {
        const promptById = new Map(detail.prompts.map((p) => [p.id, p]));
        const header = 'run_id,property,prompt_key,surface,status,mentioned,cited_domain,brand_accurate,position,competitors,sources';
        const lines = detail.observations.map((o) => {
          const p = promptById.get(o.promptDefinitionId);
          const comp = `"${o.competitors.join('; ').replace(/"/g, '""')}"`;
          const srcs = `"${o.sources.map((s) => s.url).join('; ').replace(/"/g, '""')}"`;
          return `${detail.run.id},"${detail.run.propertyName}",${p?.promptKey || ''},${o.engineSurface},${o.collectionStatus},${o.mentionedBrand},${o.citedDomain},${o.brandAccurate},${o.mentionPosition ?? ''},${comp},${srcs}`;
        });
        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        return res.status(200).send([header, ...lines].join('\n'));
      }
      return res.status(200).json({ ok: true, ...detail });
    }

    return res.status(404).json({ error: `Unknown SEO action: ${action}` });
  } catch (err) {
    if (err instanceof ForbiddenRoleError) {
      return res.status(403).json({ error: err.message });
    }
    if ((err as { code?: string })?.code === '23505') {
      return res.status(409).json({
        code: 'ACTIVE_CRAWL_CONFLICT',
        error: 'An active crawl run is already queued or running for this property.',
      });
    }
    return handleObservatoryHttpError(res, err);
  }
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  return handleSeoApiRequest(req, res);
}
