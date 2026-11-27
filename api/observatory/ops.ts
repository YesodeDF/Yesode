import crypto from 'crypto';
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { z } from 'zod';
import {
  SERVICE_SLUGS,
  type ErrorInvestigationStatus,
  type ObservatoryOverviewPayload,
  type ServiceSlug,
} from '../../src/modules/observatory/domain/entities/ObservatoryTypes.ts';
import { BudgetGuardService } from '../../src/modules/observatory/domain/services/BudgetGuardService.ts';
import { getObservatoryRuntime, tryGetObservatoryStorage } from '../../src/modules/observatory/application/ObservatoryContainer.ts';
import { AdminCookieSessionManager } from '../../src/modules/observatory/infrastructure/security/AdminCookieSessionManager.ts';

const settingsUpdateSchema = z.object({
  alertRecipients: z.array(z.string().email()).min(1).max(10).optional(),
  cooldownMinutes: z.number().int().min(5).max(1440).optional(),
  dailyEmailBudget: z.number().int().min(1).max(80).optional(),
  httpLatencyWarnMs: z.number().int().min(200).max(15000).optional(),
  httpLatencyCritMs: z.number().int().min(500).max(30000).optional(),
  dbLatencyWarnMs: z.number().int().min(100).max(10000).optional(),
  dbLatencyCritMs: z.number().int().min(300).max(20000).optional(),
  schedulerStaleMinutes: z.number().int().min(35).max(1440).optional(),
  rawRetentionDays: z.number().int().min(7).max(90).optional(),
  weeklyReportEnabled: z.boolean().optional(),
});

function verifyCronSecret(req: VercelRequest): boolean {
  const expected = (
    process.env.OBSERVATORY_CRON_SECRET ||
    process.env.CRON_SECRET ||
    ''
  ).trim();
  if (!expected) return false;

  const auth = String(req.headers.authorization || '');
  const token = auth.startsWith('Bearer ') ? auth.slice(7).trim() : auth.trim();
  if (!token) return false;

  const h1 = crypto.createHash('sha256').update(token).digest();
  const h2 = crypto.createHash('sha256').update(expected).digest();
  return crypto.timingSafeEqual(h1, h2);
}

function getClientIpHash(req: VercelRequest): string {
  const ip =
    (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() ||
    req.socket?.remoteAddress ||
    '127.0.0.1';
  return crypto.createHash('sha256').update(ip).digest('hex').slice(0, 24);
}

function parseJsonBody(req: VercelRequest): Record<string, unknown> {
  if (!req.body) return {};
  if (typeof req.body === 'string') {
    try {
      return JSON.parse(req.body) as Record<string, unknown>;
    } catch {
      return {};
    }
  }
  return req.body as Record<string, unknown>;
}

async function handleCron(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST' && req.method !== 'GET') {
    return res.status(405).json({ error: 'Method Not Allowed' });
  }
  if (!verifyCronSecret(req)) {
    return res.status(401).json({ error: 'Unauthorized cron execution' });
  }

  const runtime = getObservatoryRuntime();
  await runtime.ensureSchemaReady();
  const body = parseJsonBody(req);
  const expectedAt =
    typeof body?.expectedAt === 'string' ? body.expectedAt : new Date().toISOString();

  const summary = await runtime.runScheduledChecks.execute({
    schedulerSource: 'github_actions',
    triggerType: 'scheduled',
    expectedAt,
  });

  return res.status(200).json({ ok: true, ...summary });
}

async function handleAdmin(req: VercelRequest, res: VercelResponse) {
  const action = String(req.query.action || 'overview');
  const body = parseJsonBody(req);

  if (!AdminCookieSessionManager.verifyOriginForMutation(req)) {
    return res.status(403).json({ error: 'Origem inválida (proteção CSRF).' });
  }

  if (action === 'session' && req.method === 'GET') {
    return res.status(200).json({
      authenticated: AdminCookieSessionManager.isAuthenticatedRequest(req),
    });
  }

  if (action === 'logout' && req.method === 'POST') {
    res.setHeader('Set-Cookie', AdminCookieSessionManager.buildClearCookieHeader());
    return res.status(200).json({ ok: true, authenticated: false });
  }

  if (action === 'login' && req.method === 'POST') {
    const storage = tryGetObservatoryStorage();
    const ipHash = getClientIpHash(req);
    const rate = await AdminCookieSessionManager.checkLoginRateLimit(storage, ipHash);
    if (!rate.allowed) {
      res.setHeader('Retry-After', String(rate.retryAfterSeconds));
      return res.status(429).json({
        ok: false,
        error: `Muitas tentativas. Aguarde ${rate.retryAfterSeconds}s.`,
      });
    }

    const expectedPassword = AdminCookieSessionManager.getConfiguredAdminPassword();
    if (!expectedPassword) {
      return res.status(503).json({
        ok: false,
        error: 'OBSERVATORY_ADMIN_PASSWORD não configurada no servidor.',
      });
    }

    const providedPassword = String(body?.password || '');
    if (!AdminCookieSessionManager.verifyPasswordTimingSafe(providedPassword, expectedPassword)) {
      return res.status(401).json({ ok: false, error: 'Credenciais inválidas.' });
    }

    const session = AdminCookieSessionManager.createSessionToken();
    res.setHeader('Set-Cookie', AdminCookieSessionManager.buildSetCookieHeader(session.token));
    return res.status(200).json({ ok: true, authenticated: true, expiresAt: session.expiresAt });
  }

  if (!AdminCookieSessionManager.isAuthenticatedRequest(req)) {
    return res.status(401).json({ error: 'Não autorizado. Faça login no painel interno.' });
  }

  const runtime = getObservatoryRuntime();
  await runtime.ensureSchemaReady();
  const { storage, buffer } = runtime;

  if (action === 'overview' && req.method === 'GET') {
    // When budget >= 75% (economic/survival mode), serve cached overview for 120s to protect Neon CU-h
    const cachedOverview = await buffer.getCachedJson<ObservatoryOverviewPayload>('overview_v1');
    if (cachedOverview) {
      return res.status(200).json(cachedOverview);
    }

    const [
      services,
      uptimeSummaries,
      recentHealthChecks,
      lastSchedulerRun,
      schedulerHistory,
      incidents,
      openErrorGroups,
      notifications,
      settings,
      storageEstimateMb,
      counters,
      sentToday,
    ] = await Promise.all([
      storage.listServices(),
      storage.getUptimeSummaries30d(),
      storage.listRecentHealthChecks(18),
      storage.getLastSchedulerRun(),
      storage.listSchedulerRuns(15),
      storage.listIncidents(50),
      storage.countOpenErrorGroups(),
      storage.listNotificationLogs(40),
      storage.getSettings(),
      storage.estimateDatabaseSizeMb(),
      buffer.getMonthlyCounters(),
      storage.countSentNotificationsTodayUtc(),
    ]);

    await buffer.incrementMonthlyCounter('neonWakeupsEstimate', 1).catch(() => {});

    const budgetStatus = BudgetGuardService.evaluateBudget({
      counters,
      storageEstimateMb,
      resendEmailsToday: sentToday,
      settings,
      bufferBackend: buffer.backendKind,
    });

    const openIncidents = incidents.filter((i) => i.status !== 'resolved');
    const counts = {
      online: services.filter((s) => s.currentStatus === 'online').length,
      degraded: services.filter((s) => s.currentStatus === 'degraded').length,
      offline: services.filter((s) => s.currentStatus === 'offline').length,
      maintenance: services.filter((s) => s.currentStatus === 'maintenance').length,
      openIncidents: openIncidents.length,
      openErrorGroups,
    };

    const schedulerIsStale =
      !lastSchedulerRun ||
      Date.now() - Date.parse(lastSchedulerRun.startedAt) > settings.schedulerStaleMinutes * 60_000;

    const globalStatus: ObservatoryOverviewPayload['globalStatus'] =
      counts.offline > 0 || openIncidents.some((i) => i.severity === 'critical')
        ? 'critical'
        : counts.degraded > 0 || openIncidents.length > 0 || schedulerIsStale
        ? 'degraded'
        : 'operational';

    const payload: ObservatoryOverviewPayload = {
      generatedAt: new Date().toISOString(),
      globalStatus,
      counts,
      services,
      uptimeSummaries,
      recentHealthChecks,
      lastSchedulerRun,
      schedulerHistory,
      schedulerIsStale,
      openIncidents,
      recentIncidents: incidents,
      notifications,
      settings,
      storageEstimateMb,
      budgetStatus,
    };

    if (budgetStatus.level === 'economic_75' || budgetStatus.level === 'survival_90') {
      await buffer.setCachedJson('overview_v1', payload, 120).catch(() => {});
    }

    return res.status(200).json(payload);
  }

  if (action === 'analytics' && req.method === 'GET') {
    const days = Number(req.query.days || 30);
    const svcRaw = typeof req.query.service === 'string' ? req.query.service : undefined;
    const serviceSlug =
      svcRaw && (SERVICE_SLUGS as readonly string[]).includes(svcRaw)
        ? (svcRaw as ServiceSlug)
        : undefined;
    const analytics = await storage.getAnalyticsSummary(days, serviceSlug);
    return res.status(200).json(analytics);
  }

  if (action === 'error-groups' && req.method === 'GET') {
    const svcRaw = typeof req.query.service === 'string' ? req.query.service : undefined;
    const statusRaw = typeof req.query.status === 'string' ? req.query.status : undefined;
    const severityRaw = typeof req.query.severity === 'string' ? req.query.severity : undefined;

    const groups = await storage.listErrorGroups({
      serviceSlug:
        svcRaw && (SERVICE_SLUGS as readonly string[]).includes(svcRaw)
          ? (svcRaw as ServiceSlug)
          : undefined,
      status: statusRaw as ErrorInvestigationStatus | undefined,
      severity: severityRaw || undefined,
      limit: 100,
    });
    return res.status(200).json({ groups });
  }

  if (action === 'error-detail' && req.method === 'GET') {
    const groupId = Number(req.query.groupId || 0);
    if (!Number.isFinite(groupId) || groupId <= 0) {
      return res.status(400).json({ error: 'groupId inválido.' });
    }
    const detail = await storage.getErrorGroupDetail(groupId);
    return res.status(200).json(detail);
  }

  if (action === 'update-error-status' && (req.method === 'PATCH' || req.method === 'POST')) {
    const groupId = Number(body?.groupId || 0);
    const status = String(body?.status || '') as ErrorInvestigationStatus;
    if (
      !Number.isFinite(groupId) ||
      groupId <= 0 ||
      !['open', 'investigating', 'resolved', 'ignored'].includes(status)
    ) {
      return res.status(400).json({ error: 'Dados inválidos para atualizar bug.' });
    }
    const updated = await storage.updateErrorGroupStatus(groupId, status);
    return res.status(200).json({ ok: true, group: updated });
  }

  if (action === 'acknowledge-incident' && (req.method === 'PATCH' || req.method === 'POST')) {
    const incidentId = Number(body?.incidentId || 0);
    if (!Number.isFinite(incidentId) || incidentId <= 0) {
      return res.status(400).json({ error: 'incidentId inválido.' });
    }
    const updated = await storage.acknowledgeIncident(incidentId);
    return res.status(200).json({ ok: true, incident: updated });
  }

  if (action === 'run-manual-check' && req.method === 'POST') {
    const summary = await runtime.runScheduledChecks.execute({
      schedulerSource: 'manual_admin',
      triggerType: 'manual',
    });
    return res.status(200).json({ ok: true, ...summary });
  }

  if (action === 'send-test-email' && req.method === 'POST') {
    const recipients = Array.isArray(body?.recipients)
      ? body.recipients.filter((x: unknown): x is string => typeof x === 'string')
      : undefined;
    const log = await runtime.alerts.sendManualTestEmail(recipients);
    return res.status(200).json({ ok: log.deliveryStatus === 'sent', log });
  }

  if (action === 'update-settings' && (req.method === 'PATCH' || req.method === 'POST')) {
    const validated = settingsUpdateSchema.safeParse(body);
    if (!validated.success) {
      return res.status(400).json({ error: 'Configurações inválidas.' });
    }
    const settings = await storage.updateSettings(validated.data);
    return res.status(200).json({ ok: true, settings });
  }

  return res.status(400).json({ error: 'Ação administrativa desconhecida.' });
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  res.setHeader('X-Content-Type-Options', 'nosniff');

  const route = String(req.query.route || 'admin');

  try {
    if (route === 'cron') {
      return await handleCron(req, res);
    }
    return await handleAdmin(req, res);
  } catch (err: unknown) {
    console.error('[Observatory Ops Error]:', err instanceof Error ? err.message : err);
    return res.status(500).json({ error: err instanceof Error ? err.message : 'Erro interno no Observatory.' });
  }
}
