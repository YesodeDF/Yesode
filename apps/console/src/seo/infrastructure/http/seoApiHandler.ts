import type { VercelRequest, VercelResponse } from '@vercel/node';
import { SEO_DIMENSIONS, assertStaticUrlSafe } from '@yesode/seo-core';
import { getObservatoryRuntime } from '../../../observatory/application/ObservatoryContainer.ts';
import { AdminCookieSessionManager } from '../../../observatory/infrastructure/security/AdminCookieSessionManager.ts';
import { handleObservatoryHttpError, parseJsonBody } from '../../../observatory/infrastructure/http/httpUtils.ts';
import { AdminHostGuard } from '../../../security/AdminHostGuard.ts';
import { AuthorizationGuard, ForbiddenRoleError } from '../../../security/AuthorizationGuard.ts';
import { AuditLogService } from '../../../audit/AuditLogService.ts';
import { createNeonSqlRunner, type InternalSqlRunner } from '../../../internal-os/InternalOsDb.ts';
import { ensureSeoSchema } from '../db/SeoSchemaBootstrap.ts';
import { SeoRepository } from '../db/SeoPropertyRepository.ts';
import { SeoAuditService, type SeoTaskStatus } from '../../audit/SeoAuditService.ts';
import { resolveSnapshotStorageFromEnv } from '../storage/SnapshotStorageAdapters.ts';
import { IntegrationSecretCipher } from '../crypto/IntegrationSecretCipher.ts';
import {
  GithubIssueRestAdapter,
  formatSeoTaskIssueBody,
  type GithubIssuePort,
} from '../github/GithubIssueAdapter.ts';
import { CrawlWorker } from '../../../../worker/seo/CrawlWorker.ts';
import type { HttpFetcherOptions } from '../../../../worker/seo/HttpFetcher.ts';

function isOwnYesodeDomain(rawUrl: string): boolean {
  try {
    const host = new URL(rawUrl).hostname.toLowerCase();
    return host === 'yesode.com' || host.endsWith('.yesode.com');
  } catch {
    return false;
  }
}

async function dispatchGithubWorkerWorkflow(runId: number): Promise<boolean> {
  const token = process.env.SEO_GITHUB_TOKEN?.trim();
  const ownerRepo = process.env.SEO_WORKER_REPO?.trim() || 'YesodeDF/Yesode';
  if (!token || !ownerRepo.includes('/')) return false;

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
  return res.ok;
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

    if (action === 'overview' && req.method === 'GET') {
      await AuthorizationGuard.requireRole(sql, actor.id, 'viewer');
      let properties = await repo.listProperties();
      if (properties.length === 0) {
        await repo.seedDefaultYesodeProperties();
        properties = await repo.listProperties();
      }
      const runs = await sql.query(
        `SELECT id, property_id, mode, status, pages_discovered, pages_crawled, pages_failed, created_at, finished_at
         FROM seo_intelligence.seo_crawl_runs
         ORDER BY id DESC
         LIMIT 50`,
      );
      const latestCompleted = runs.find((r) => String(r.status) === 'completed');
      let openCounts = { error: 0, warning: 0, opportunity: 0 };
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
      const rows = await sql.query(
        `INSERT INTO seo_intelligence.seo_properties
           (group_key, name, base_url, default_access_policy, default_expected_indexation, verification_status, crawl_config_json)
         VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb)
         RETURNING id`,
        [
          String(body.groupKey || 'external'),
          name,
          safeUrl.origin,
          String(body.defaultAccessPolicy || 'public'),
          String(body.defaultExpectedIndexation || 'indexable'),
          isOwnYesodeDomain(safeUrl.origin) ? 'verified_owner' : 'pending',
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
        summary: { name, baseUrl: safeUrl.origin },
      });
      return res.status(201).json({ ok: true, id: propertyId, baseUrl: safeUrl.origin });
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
        `SELECT id, base_url FROM seo_intelligence.seo_properties WHERE id = $1 LIMIT 1`,
        [propertyId],
      );
      if (!propRows[0]) {
        return res.status(404).json({ error: 'Property not found.' });
      }
      const baseUrl = String(propRows[0].base_url);
      const mode: 'http_only' | 'http_plus_js' =
        body.mode === 'http_plus_js' ? 'http_plus_js' : 'http_only';
      const runNow = Boolean(body.runNow);

      if (mode === 'http_plus_js' && !isOwnYesodeDomain(baseUrl) && !process.env.SEO_EGRESS_PROXY_URL?.trim()) {
        return res.status(400).json({
          error:
            'Playwright (http_plus_js) on external domains requires SEO_EGRESS_PROXY_URL configured for SSRF isolation. Use http_only mode.',
        });
      }

      const maxPages = runNow
        ? Math.min(30, Math.max(1, Number(body.maxPages) || 25))
        : Math.min(1000, Math.max(1, Number(body.maxPages) || 250));

      const runId = await repo.enqueueCrawlRun({
        propertyId,
        mode: runNow ? 'http_only' : mode,
        maxPages,
        seedUrls: [baseUrl],
      });

      await AuditLogService.record(sql, {
        actorUserId: actor.id,
        actorEmail: actor.email,
        entityType: 'seo_crawl_run',
        entityId: String(runId),
        action: runNow ? 'run_now' : 'enqueue',
        summary: { propertyId, maxPages, mode: runNow ? 'http_only' : mode },
      });

      if (runNow) {
        const worker = new CrawlWorker(sql, resolveSnapshotStorageFromEnv(), {
          requestDelayMs: 100,
          batchSize: 5,
          fetcherOptions: injectedFetcherOptions,
        });
        const report = await worker.executeRun(runId);
        return res.status(201).json({ ok: true, runId, executedNow: true, report });
      }

      const dispatched = await dispatchGithubWorkerWorkflow(runId).catch(() => false);
      return res.status(201).json({ ok: true, runId, executedNow: false, workerDispatched: dispatched });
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
         WHERE id = $1 AND status IN ('queued', 'running')`,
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
         JOIN seo_intelligence.seo_crawl_runs cr ON cr.property_id = r.property_id
         WHERE cr.id = $1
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
      const fingerprints = Array.isArray(body.fingerprints) ? body.fingerprints : [];
      const affectedUrls = Array.isArray(body.affectedUrls) ? body.affectedUrls : [];
      const rows = await sql.query(
        `INSERT INTO seo_intelligence.seo_tasks
           (property_id, recommendation_id, title, status, affected_fingerprints_json, affected_urls_json, assignee_user_id)
         VALUES ($1, $2, $3, 'triaged', $4::jsonb, $5::jsonb, $6)
         RETURNING id`,
        [
          propertyId,
          body.recommendationId ? Number(body.recommendationId) : null,
          title,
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
        summary: { propertyId, title, urlsCount: affectedUrls.length },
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
      ];
      if (!Number.isInteger(taskId) || !allowedStatuses.includes(nextStatus)) {
        return res.status(400).json({ error: 'Valid task id and status are required.' });
      }
      if (nextStatus === 'verified') {
        return res.status(400).json({
          error: 'Status "verified" can only be set automatically by a full-coverage verification crawl.',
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
        summary: { status: nextStatus },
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

    return res.status(404).json({ error: `Unknown SEO action: ${action}` });
  } catch (err) {
    if (err instanceof ForbiddenRoleError) {
      return res.status(403).json({ error: err.message });
    }
    if ((err as { code?: string })?.code === '23505') {
      return res.status(409).json({ error: 'An active crawl run is already queued or running for this property.' });
    }
    return handleObservatoryHttpError(res, err);
  }
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  return handleSeoApiRequest(req, res);
}
