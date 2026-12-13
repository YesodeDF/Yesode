import {
  SearchAccess,
  isSearchAccessNotProvisionedError,
} from '../../../../packages/shared/src/search-access/SearchAccess.ts';
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { InMemoryRateLimiter, RateLimitExceededError, resolveClientIp } from '@yesode/shared/http-security';
import { createPortalNeonSqlRunner } from '../db/PortalDb.ts';
import { ensurePortalSchema } from '../db/PortalSchemaBootstrap.ts';
import { PortalAuthService } from '../auth/PortalAuthService.ts';
import { PortalProjectsRepository } from '../projects/PortalProjectsRepository.ts';
import { PortalDeliverablesRepository } from '../deliverables/PortalDeliverablesRepository.ts';
import {
  PortalRequestsRepository,
  type PortalRequestCategory,
} from '../requests/PortalRequestsRepository.ts';
import { PortalExternalViewsRepository } from '../finance/PortalExternalViewsRepository.ts';
import {
  PortalCommunityRepository,
  type FeedbackCategory,
} from '../community/PortalCommunityRepository.ts';
import {
  authenticatePortalRequest,
  isPortalCsrfSafe,
} from '../security/PortalAuthGuard.ts';
import {
  resolvePortalStorageFromEnv,
  verifySignedDownloadToken,
  type PortalStorageProvider,
} from '../storage/PortalStorageProvider.ts';

let cachedStorage: PortalStorageProvider | null = null;
function getPortalStorage(): PortalStorageProvider {
  if (!cachedStorage) {
    cachedStorage = resolvePortalStorageFromEnv();
  }
  return cachedStorage;
}
const sharedStorage = {
  putObject: (k: string, b: Buffer, m: string) => getPortalStorage().putObject(k, b, m),
  getObject: (k: string) => getPortalStorage().getObject?.(k) ?? Promise.resolve(null),
  getSignedDownloadUrl: (p: { versionId: number; companyId: number; storageKey: string; filename: string }) =>
    getPortalStorage().getSignedDownloadUrl(p),
};

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive, nosnippet');

  if (req.method !== 'GET' && !isPortalCsrfSafe(req.headers)) {
    return res.status(403).json({ error: 'Cross-site request blocked.' });
  }

  try {
    const ip = resolveClientIp(req);
    InMemoryRateLimiter.getInstance().check(ip, 'portal_api', 60, 60);

    const sql = createPortalNeonSqlRunner();
    await ensurePortalSchema(sql);

    const session = await authenticatePortalRequest(sql, req.headers.cookie);
    if (!session) {
      return res.status(401).json({ error: 'Portal authentication required.' });
    }

    // Company context is ALWAYS derived from the verified server-side session, never from request params.
    const { companyId, userId, email, role } = session;
    const resource = String(req.query.resource || '').trim();
    const action = String(req.query.action || '').trim();

    if (resource === 'search-intelligence') {
      if (process.env.SEARCH_WORKSPACE_ENABLED !== '1') return res.status(503).json({ error: 'Workspace unavailable.' });
      try {
        const search = new SearchAccess(sql);
        if (!await search.isEnabled(companyId)) return res.status(403).json({ error: 'Product not enabled.' });

        if (req.method === 'GET') {
          if (action === 'projects') return res.status(200).json({ items: await search.listProjects(companyId) });
          if (action === 'entitlement') {
            const entitlement = await search.getEntitlement(companyId);
            const requests = await search.listAuditRequests(companyId);
            return res.status(200).json({ entitlement, requests });
          }
          const id = Number(req.query.id);
          if (!Number.isSafeInteger(id) || id <= 0) return res.status(400).json({ error: 'Invalid identifier.' });
          if (action === 'runs') return res.status(200).json({ items: await search.listRuns(companyId, id) });
          if (action === 'findings') return res.status(200).json({ items: await search.listFindings(companyId, id) });
          if (action === 'recommendations') return res.status(200).json({ items: await search.listRecommendations(companyId, id) });
          return res.status(404).json({ error: 'Unknown resource.' });
        }

        if (req.method === 'POST' && action === 'request-audit') {
          if (role !== 'client_owner' && role !== 'client_member') {
            return res.status(403).json({ error: 'Read-only member cannot request audits.' });
          }
          const body = (typeof req.body === 'object' && req.body ? req.body : {}) as Record<string, unknown>;
          const propertyId = Number(body.propertyId);
          if (!Number.isSafeInteger(propertyId) || propertyId <= 0) {
            return res.status(400).json({ error: 'Invalid property identifier.' });
          }
          const result = await search.requestAudit(companyId, propertyId, userId);
          if (!result.ok) {
            const status = result.reason === 'not_eligible' ? 403 : 409;
            return res.status(status).json({ error: result.reason });
          }
          return res.status(201).json({ ok: true, request: result.request });
        }

        return res.status(405).json({ error: 'Method not allowed.' });
      } catch (err) {
        if (isSearchAccessNotProvisionedError(err)) {
          return res.status(503).json({ error: 'Workspace unavailable.' });
        }
        throw err;
      }
    }

    const projectsRepo = new PortalProjectsRepository(sql);
    const deliverablesRepo = new PortalDeliverablesRepository(sql);
    const requestsRepo = new PortalRequestsRepository(sql);
    const externalRepo = new PortalExternalViewsRepository(sql);
    const communityRepo = new PortalCommunityRepository(sql);

    if (req.method === 'GET') {
      if (action === 'download') {
        const token = String(req.query.token || '');
        const verified = verifySignedDownloadToken(token, companyId);
        if (!verified) {
          return res.status(403).json({ error: 'Download link expired or unauthorized.' });
        }
        const buf = await sharedStorage.getObject(verified.storageKey);
        if (!buf) {
          return res.status(404).json({ error: 'File object not found in storage.' });
        }
        res.setHeader('Content-Disposition', 'attachment');
        res.setHeader('X-Content-Type-Options', 'nosniff');
        return res.status(200).send(buf);
      }

      if (resource === 'overview') {
        const [projects, updates, requests, news, allDeliverables, finance] = await Promise.all([
          projectsRepo.listClientProjects(companyId),
          projectsRepo.listRecentPublishedUpdates(companyId, 8),
          requestsRepo.listClientRequests(companyId),
          communityRepo.listNewsFeed(companyId),
          communityRepo.listAllCompanyDeliverables(companyId),
          externalRepo.getClientFinanceSummary(companyId),
        ]);
        return res.status(200).json({
          organization: { id: companyId, name: session.companyName },
          projects,
          recentUpdates: updates,
          openRequestsCount: requests.filter((r) => !['resolved', 'closed'].includes(r.externalStatus)).length,
          latestNews: news.slice(0, 4),
          pendingDeliverables: allDeliverables.filter((d) => d.needsApproval).slice(0, 5),
          totalDeliverablesCount: allDeliverables.length,
          openFinanceTotals: finance.totals,
          upcomingPaymentsCount: finance.items.filter((i) => i.status !== 'paid').length,
        });
      }

      if (resource === 'feedback') {
        const items = await communityRepo.listFeedback(companyId);
        return res.status(200).json({ items });
      }

      if (resource === 'news') {
        const items = await communityRepo.listNewsFeed(companyId);
        return res.status(200).json({ items });
      }

      if (resource === 'deliverables-all') {
        const items = await communityRepo.listAllCompanyDeliverables(companyId);
        return res.status(200).json({ items });
      }

      if (resource === 'projects') {
        const projects = await projectsRepo.listClientProjects(companyId);
        return res.status(200).json({ items: projects });
      }

      if (resource === 'project') {
        const projectId = Number(req.query.projectId);
        if (!Number.isFinite(projectId)) return res.status(400).json({ error: 'Invalid projectId.' });
        const detail = await projectsRepo.getClientProjectDetail(companyId, projectId);
        if (!detail) return res.status(404).json({ error: 'Project not found.' });
        return res.status(200).json(detail);
      }

      if (resource === 'deliverables') {
        const projectId = Number(req.query.projectId);
        if (!Number.isFinite(projectId)) return res.status(400).json({ error: 'Invalid projectId.' });
        const items = await deliverablesRepo.listClientDeliverables(companyId, projectId);
        return res.status(200).json({ items });
      }

      if (resource === 'requests') {
        const items = await requestsRepo.listClientRequests(companyId);
        return res.status(200).json({ items });
      }

      if (resource === 'request') {
        const requestId = Number(req.query.requestId);
        if (!Number.isFinite(requestId)) return res.status(400).json({ error: 'Invalid requestId.' });
        const detail = await requestsRepo.getClientRequestDetail(companyId, requestId);
        if (!detail) return res.status(404).json({ error: 'Request not found.' });
        return res.status(200).json(detail);
      }

      if (resource === 'meetings') {
        const items = await externalRepo.listClientMeetings(companyId);
        return res.status(200).json({ items });
      }

      if (resource === 'finance') {
        const summary = await externalRepo.getClientFinanceSummary(companyId);
        return res.status(200).json(summary);
      }

      if (resource === 'profile') {
        const prefRows = await sql.query(
          `SELECT email_project_updates, email_deliverables, email_requests, email_finance
           FROM client_portal.notification_preferences WHERE user_id = $1 LIMIT 1`,
          [userId]
        );
        return res.status(200).json({
          user: session,
          preferences: prefRows[0] || {
            email_project_updates: true,
            email_deliverables: true,
            email_requests: true,
            email_finance: true,
          },
        });
      }
    }

    const body = (typeof req.body === 'object' && req.body ? req.body : {}) as Record<string, unknown>;

    if (req.method === 'POST') {
      if (resource === 'deliverable-download') {
        const versionId = Number(body.versionId);
        if (!Number.isFinite(versionId)) return res.status(400).json({ error: 'Invalid versionId.' });
        const signed = await deliverablesRepo.getSignedDownloadForClient(
          companyId,
          userId,
          email,
          versionId,
          sharedStorage
        );
        return res.status(200).json(signed);
      }

      if (resource === 'deliverable-review') {
        const versionId = Number(body.versionId);
        const decision = String(body.decision || '') as 'approved' | 'revision_requested' | 'comment';
        if (!Number.isFinite(versionId) || !['approved', 'revision_requested', 'comment'].includes(decision)) {
          return res.status(400).json({ error: 'Invalid review payload.' });
        }
        const resReview = await deliverablesRepo.submitReview(companyId, userId, email, role, {
          versionId,
          decision,
          commentText: typeof body.commentText === 'string' ? body.commentText : undefined,
          statementText: typeof body.statementText === 'string' ? body.statementText : undefined,
          idempotencyKey: typeof body.idempotencyKey === 'string' ? body.idempotencyKey : undefined,
          requestScopeChange: Boolean(body.requestScopeChange),
        });
        return res.status(201).json(resReview);
      }

      if (resource === 'requests') {
        const created = await requestsRepo.createClientRequest(companyId, userId, email, role, {
          projectId: body.projectId != null ? Number(body.projectId) : null,
          category: String(body.category || 'support') as PortalRequestCategory,
          title: String(body.title || ''),
          description: String(body.description || ''),
          idempotencyKey: typeof body.idempotencyKey === 'string' ? body.idempotencyKey : undefined,
        });
        return res.status(201).json(created);
      }

      if (resource === 'feedback') {
        const created = await communityRepo.submitFeedback(
          companyId,
          userId,
          email,
          role,
          {
            projectId: body.projectId != null && body.projectId !== '' ? Number(body.projectId) : null,
            category: String(body.category || 'general') as FeedbackCategory,
            rating: Number(body.rating),
            comment: String(body.comment || ''),
          },
          Boolean(session.isAdminPreview)
        );
        return res.status(201).json(created);
      }

      if (resource === 'request-message') {
        const requestId = Number(body.requestId);
        if (!Number.isFinite(requestId)) return res.status(400).json({ error: 'Invalid requestId.' });
        const msg = await requestsRepo.addClientMessage(companyId, userId, email, role, {
          requestId,
          body: String(body.body || ''),
          idempotencyKey: typeof body.idempotencyKey === 'string' ? body.idempotencyKey : undefined,
        });
        return res.status(201).json(msg);
      }
    }

    if (req.method === 'PUT' && resource === 'profile') {
      const authService = new PortalAuthService(sql);
      await authService.updateProfile(userId, companyId, {
        fullName: String(body.fullName || session.fullName),
        phone: typeof body.phone === 'string' ? body.phone : '',
        jobTitle: typeof body.jobTitle === 'string' ? body.jobTitle : '',
      });
      if (body.preferences && typeof body.preferences === 'object') {
        const p = body.preferences as Record<string, unknown>;
        await sql.query(
          `INSERT INTO client_portal.notification_preferences (
             user_id, email_project_updates, email_deliverables, email_requests, email_finance
           ) VALUES ($1, $2, $3, $4, $5)
           ON CONFLICT (user_id) DO UPDATE
             SET email_project_updates = EXCLUDED.email_project_updates,
                 email_deliverables = EXCLUDED.email_deliverables,
                 email_requests = EXCLUDED.email_requests,
                 email_finance = EXCLUDED.email_finance,
                 updated_at = NOW()`,
          [
            userId,
            p.email_project_updates !== false,
            p.email_deliverables !== false,
            p.email_requests !== false,
            p.email_finance !== false,
          ]
        );
      }
      return res.status(200).json({ ok: true });
    }

    return res.status(400).json({ error: 'Unsupported Portal resource.' });
  } catch (err) {
    if (err instanceof RateLimitExceededError) {
      return res.status(429).json({ error: err.message });
    }
    const msg = err instanceof Error ? err.message : 'Portal API error.';
    if (msg.startsWith('FORBIDDEN:')) {
      return res.status(403).json({ error: msg });
    }
    return res.status(400).json({ error: msg });
  }
}
