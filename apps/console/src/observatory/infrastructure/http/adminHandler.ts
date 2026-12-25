import crypto from 'crypto';
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { z } from 'zod';
import {
  SERVICE_SLUGS,
  type ErrorInvestigationStatus,
  type ObservatoryOverviewPayload,
  type ServiceSlug,
} from '../../domain/entities/ObservatoryTypes.ts';
import { BudgetGuardService } from '../../domain/services/BudgetGuardService.ts';
import { getObservatoryRuntime, tryGetObservatoryStorage } from '../../application/ObservatoryContainer.ts';
import { AdminCookieSessionManager } from '../../infrastructure/security/AdminCookieSessionManager.ts';
import { isOidcEnabled } from '../../../auth/bff/authBffHandlers.ts';
import { AdminHostGuard } from '../../../security/AdminHostGuard.ts';
import { PasswordHasher } from '../../infrastructure/security/PasswordHasher.ts';
import { TotpService } from '../../infrastructure/security/TotpService.ts';
import { handleObservatoryHttpError, parseJsonBody } from './httpUtils.ts';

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

function verifySetupToken(req: VercelRequest): boolean {
  const expected = (process.env.OBSERVATORY_SETUP_TOKEN || '').trim();
  if (!expected) return false;

  const provided = String(req.headers['x-setup-token'] || '').trim();
  if (!provided) return false;

  const h1 = crypto.createHash('sha256').update(provided).digest();
  const h2 = crypto.createHash('sha256').update(expected).digest();
  return crypto.timingSafeEqual(h1, h2);
}

function getClientIpHash(req: VercelRequest): string {
  const realIp = (req.headers['x-real-ip'] as string)?.trim();
  const vercelIp = (req.headers['x-vercel-forwarded-for'] as string)?.split(',')[0]?.trim();
  const fwdIp = (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim();
  const ip = realIp || vercelIp || fwdIp || req.socket?.remoteAddress || '127.0.0.1';
  return crypto.createHash('sha256').update(ip).digest('hex').slice(0, 24);
}

export async function handleAdmin(req: VercelRequest, res: VercelResponse) {
  if (!AdminHostGuard.isAllowed(req)) {
    return res.status(403).json({
      error: 'Administrative endpoint restricted to Console host.',
    });
  }

  const action = String(req.query.action || 'overview');
  const body = parseJsonBody(req);

  if (!AdminCookieSessionManager.verifyOriginForMutation(req) || !AdminHostGuard.isCsrfSafe(req)) {
    return res.status(403).json({ error: 'Invalid request origin (CSRF protection).' });
  }

  if (
    isOidcEnabled() &&
    (action === 'login' ||
      action === 'setup-initial-admin' ||
      action === 'change-password' ||
      action === 'reset-admin-password' ||
      action === 'create-admin' ||
      action === 'refresh' ||
      action === 'setup-2fa' ||
      action === 'verify-2fa' ||
      action === 'disable-2fa')
  ) {
    return res.status(410).json({
      code: 'OIDC_ONLY_MODE',
      error: 'Legacy authentication disabled; use Identity Admin OIDC Passkey.',
    });
  }

  if (action === 'session' && req.method === 'GET') {
    const runtime = tryGetObservatoryStorage() ? getObservatoryRuntime() : null;
    if (!runtime) {
      console.error('[ops] Neon database URL is not configured on the server.');
      return res.status(503).json({
        authenticated: false,
        setupRequired: false,
        code: 'NO_DATABASE_URL',
        error: 'Database service is unavailable on the server.',
      });
    }

    await runtime.ensureSchemaReady();
    const hasAdmin = await runtime.storage.hasActiveAdminUser();
    if (!hasAdmin) {
      return res.status(200).json({
        authenticated: false,
        setupRequired: true,
      });
    }

    const auth = await AdminCookieSessionManager.isAuthenticatedRequest(
      req,
      runtime.storage,
      runtime.buffer
    );
    if (auth.authenticated) {
      const activeUser = auth.adminId
        ? await runtime.storage.getActiveAdminById(auth.adminId)
        : null;
      return res.status(200).json({
        authenticated: true,
        setupRequired: false,
        username: auth.username,
        email: auth.email,
        totpEnabled: Boolean(activeUser?.totpEnabled),
      });
    }

    const rawRefresh = AdminCookieSessionManager.getRefreshTokenFromRequest(req);
    if (rawRefresh) {
      const rotated = await AdminCookieSessionManager.rotateRefreshSession(
        rawRefresh,
        runtime.storage,
        runtime.buffer,
        {
          ipHash: getClientIpHash(req),
          userAgent: String(req.headers['user-agent'] || '').slice(0, 160),
        }
      );
      if (rotated.ok) {
        res.setHeader(
          'Set-Cookie',
          AdminCookieSessionManager.buildSetAuthCookies(rotated.accessToken, rotated.refreshToken)
        );
        return res.status(200).json({
          authenticated: true,
          setupRequired: false,
          username: rotated.admin.username,
          email: rotated.admin.email,
          totpEnabled: Boolean(rotated.admin.totpEnabled),
        });
      }
      res.setHeader('Set-Cookie', AdminCookieSessionManager.buildClearAuthCookies());
    }

    return res.status(200).json({
      authenticated: false,
      setupRequired: false,
    });
  }

  if (action === 'refresh' && req.method === 'POST') {
    const runtime = getObservatoryRuntime();
    await runtime.ensureSchemaReady();
    const { storage, buffer } = runtime;

    const ipHash = getClientIpHash(req);
    const rate = await AdminCookieSessionManager.checkLoginRateLimit(storage, buffer, ipHash);
    if (!rate.allowed) {
      res.setHeader('Retry-After', String(rate.retryAfterSeconds));
      return res.status(429).json({
        ok: false,
        error: `Too many refresh attempts. Wait ${rate.retryAfterSeconds}s.`,
      });
    }

    const rawRefresh = AdminCookieSessionManager.getRefreshTokenFromRequest(req);
    const rotated = await AdminCookieSessionManager.rotateRefreshSession(
      rawRefresh,
      storage,
      buffer,
      {
        ipHash,
        userAgent: String(req.headers['user-agent'] || '').slice(0, 160),
      }
    );

    if (!rotated.ok) {
      res.setHeader('Set-Cookie', AdminCookieSessionManager.buildClearAuthCookies());
      return res.status(401).json({
        ok: false,
        authenticated: false,
        code: rotated.reason === 'reuse_detected' ? 'REFRESH_REUSE_DETECTED' : 'REFRESH_INVALID',
        error: 'Session expired. Please sign in again.',
      });
    }

    res.setHeader(
      'Set-Cookie',
      AdminCookieSessionManager.buildSetAuthCookies(rotated.accessToken, rotated.refreshToken)
    );
    return res.status(200).json({
      ok: true,
      authenticated: true,
      expiresAt: rotated.accessExpiresAt,
      username: rotated.admin.username,
      email: rotated.admin.email,
      totpEnabled: Boolean(rotated.admin.totpEnabled),
    });
  }

  if (action === 'logout' && req.method === 'POST') {
    const storage = tryGetObservatoryStorage();
    if (storage) {
      await AdminCookieSessionManager.revokeRefreshSessionFromRequest(req, storage).catch(() => {});
    }
    res.setHeader('Set-Cookie', AdminCookieSessionManager.buildClearAuthCookies());
    return res.status(200).json({ ok: true, authenticated: false });
  }

  if (action === 'setup-initial-admin' && req.method === 'POST') {
    if (!verifySetupToken(req)) {
      return res.status(403).json({
        ok: false,
        error: 'Invalid or missing setup token.',
      });
    }

    const runtime = getObservatoryRuntime();
    await runtime.ensureSchemaReady();
    const { storage, buffer } = runtime;

    const ipHash = getClientIpHash(req);
    const rate = await AdminCookieSessionManager.checkLoginRateLimit(storage, buffer, ipHash);
    if (!rate.allowed) {
      res.setHeader('Retry-After', String(rate.retryAfterSeconds));
      return res.status(429).json({
        ok: false,
        error: `Too many attempts. Wait ${rate.retryAfterSeconds}s.`,
      });
    }

    const rawUsers = Array.isArray(body?.users)
      ? body.users
      : [
          {
            email: String(body?.email || ''),
            password: String(body?.password || ''),
          },
        ];

    if (rawUsers.length === 0 || rawUsers.length > 5) {
      return res.status(400).json({ ok: false, error: 'Provide between 1 and 5 initial users.' });
    }

    const seenEmails = new Set<string>();
    const preparedUsers: Array<{ username: string; email: string; passwordHash: string }> = [];

    for (const u of rawUsers) {
      const emailNorm = String((u as Record<string, unknown>)?.email || '')
        .trim()
        .toLowerCase();
      const password = String((u as Record<string, unknown>)?.password || '');
      if (!/^[^\s@]+@yesode\.com$/.test(emailNorm)) {
        return res.status(400).json({ ok: false, error: `Invalid @yesode.com email: ${emailNorm || '(empty)'}` });
      }
      if (seenEmails.has(emailNorm)) {
        return res.status(400).json({ ok: false, error: `Duplicate email: ${emailNorm}` });
      }
      seenEmails.add(emailNorm);

      const strength = PasswordHasher.validatePasswordStrength(password);
      if (!strength.ok) {
        return res.status(400).json({ ok: false, error: `${emailNorm}: ${strength.error}` });
      }
      preparedUsers.push({
        username: emailNorm,
        email: emailNorm,
        passwordHash: PasswordHasher.hashPassword(password),
      });
    }

    const createdList = await storage.createInitialAdmins(preparedUsers);
    if (createdList.length === 0) {
      return res.status(409).json({
        ok: false,
        error: 'Admin users are already registered in Neon. Please sign in normally.',
      });
    }

    const primaryAdmin = createdList[0];
    const session = await AdminCookieSessionManager.createAuthSessionPair(
      primaryAdmin,
      storage,
      buffer,
      {
        ipHash,
        userAgent: String(req.headers['user-agent'] || '').slice(0, 160),
      }
    );
    res.setHeader(
      'Set-Cookie',
      AdminCookieSessionManager.buildSetAuthCookies(session.accessToken, session.refreshToken)
    );
    return res.status(201).json({
      ok: true,
      authenticated: true,
      expiresAt: session.accessExpiresAt,
      username: primaryAdmin.username,
      email: primaryAdmin.email,
      createdCount: createdList.length,
    });
  }

  if (action === 'login' && req.method === 'POST') {
    const runtime = getObservatoryRuntime();
    await runtime.ensureSchemaReady();
    const { storage, buffer } = runtime;

    const ipHash = getClientIpHash(req);
    const rate = await AdminCookieSessionManager.checkLoginRateLimit(storage, buffer, ipHash);
    if (!rate.allowed) {
      res.setHeader('Retry-After', String(rate.retryAfterSeconds));
      return res.status(429).json({
        ok: false,
        error: `Too many attempts. Wait ${rate.retryAfterSeconds}s.`,
      });
    }

    const identifier = String(body?.email || body?.username || '').trim().toLowerCase();
    const providedPassword = String(body?.password || '');
    if (!identifier) {
      return res.status(400).json({ ok: false, error: 'Provide the user email.' });
    }

    const idRate = await AdminCookieSessionManager.checkIdentifierLoginRateLimit(
      storage,
      buffer,
      identifier
    );
    if (!idRate.allowed) {
      res.setHeader('Retry-After', String(idRate.retryAfterSeconds));
      return res.status(429).json({
        ok: false,
        error: `Too many attempts for this account. Wait ${idRate.retryAfterSeconds}s.`,
      });
    }

    const verification = await AdminCookieSessionManager.verifyAdminCredentials(
      storage,
      identifier,
      providedPassword
    );

    if (verification.setupRequired) {
      return res.status(409).json({
        ok: false,
        setupRequired: true,
        error: 'No admin user registered in Neon yet. Create initial access first.',
      });
    }

    if (!verification.ok || !verification.admin) {
      return res.status(401).json({ ok: false, error: 'Invalid email or password.' });
    }

    if (verification.admin.totpEnabled && verification.admin.totpSecretEncrypted) {
      const totpCode = String(body?.totpCode || '').trim();
      if (!totpCode) {
        return res.status(200).json({
          ok: false,
          authenticated: false,
          totpRequired: true,
        });
      }
      const plainSecret = TotpService.decryptSecret(verification.admin.totpSecretEncrypted);
      if (!TotpService.verifyCode(plainSecret, totpCode)) {
        return res.status(401).json({
          ok: false,
          totpRequired: true,
          error: 'Invalid 2FA verification code.',
        });
      }
    }

    await storage.recordAdminLoginSuccess(verification.admin.id);
    const session = await AdminCookieSessionManager.createAuthSessionPair(
      verification.admin,
      storage,
      buffer,
      {
        ipHash,
        userAgent: String(req.headers['user-agent'] || '').slice(0, 160),
      }
    );
    res.setHeader(
      'Set-Cookie',
      AdminCookieSessionManager.buildSetAuthCookies(session.accessToken, session.refreshToken)
    );
    return res.status(200).json({
      ok: true,
      authenticated: true,
      expiresAt: session.accessExpiresAt,
      username: verification.admin.username,
      email: verification.admin.email,
      totpEnabled: Boolean(verification.admin.totpEnabled),
    });
  }

  const runtime = getObservatoryRuntime();
  await runtime.ensureSchemaReady();
  const { storage, buffer } = runtime;

  const authCheck = await AdminCookieSessionManager.isAuthenticatedRequest(req, storage, buffer);
  if (!authCheck.authenticated || !authCheck.adminId) {
    return res.status(401).json({
      code: 'TOKEN_EXPIRED',
      error: 'Unauthorized. Please sign in to the internal portal.',
    });
  }

  if (action === 'setup-2fa' && req.method === 'POST') {
    const adminUser = await storage.getActiveAdminById(authCheck.adminId);
    if (!adminUser) {
      return res.status(404).json({ ok: false, error: 'Admin user not found.' });
    }
    const secret = TotpService.generateSecret();
    const encrypted = TotpService.encryptSecret(secret);
    await storage.updateAdminTotp(adminUser.id, encrypted, false);
    const otpauthUri = TotpService.buildOtpAuthUri(adminUser.email || adminUser.username, secret);
    return res.status(200).json({ ok: true, secret, otpauthUri });
  }

  if (action === 'verify-2fa' && req.method === 'POST') {
    const adminUser = await storage.getActiveAdminById(authCheck.adminId);
    if (!adminUser || !adminUser.totpSecretEncrypted) {
      return res.status(400).json({ ok: false, error: '2FA setup has not been initiated.' });
    }
    const totpCode = String(body?.totpCode || '').trim();
    const plainSecret = TotpService.decryptSecret(adminUser.totpSecretEncrypted);
    if (!TotpService.verifyCode(plainSecret, totpCode)) {
      return res.status(401).json({ ok: false, error: 'Invalid 2FA verification code.' });
    }
    await storage.updateAdminTotp(adminUser.id, adminUser.totpSecretEncrypted, true);
    return res.status(200).json({ ok: true, totpEnabled: true });
  }

  if (action === 'disable-2fa' && req.method === 'POST') {
    const adminUser = await storage.getActiveAdminById(authCheck.adminId);
    if (!adminUser || !adminUser.totpEnabled || !adminUser.totpSecretEncrypted) {
      return res.status(400).json({ ok: false, error: '2FA is not currently enabled.' });
    }
    const totpCode = String(body?.totpCode || '').trim();
    const plainSecret = TotpService.decryptSecret(adminUser.totpSecretEncrypted);
    if (!TotpService.verifyCode(plainSecret, totpCode)) {
      return res.status(401).json({ ok: false, error: 'Invalid 2FA verification code.' });
    }
    await storage.updateAdminTotp(adminUser.id, null, false);
    return res.status(200).json({ ok: true, totpEnabled: false });
  }

  if (action === 'admin-users' && req.method === 'GET') {
    const users = await storage.listAdminUsers();
    return res.status(200).json({ users });
  }

  if (action === 'create-admin' && req.method === 'POST') {
    const emailNorm = String(body?.email || '').trim().toLowerCase();
    const password = String(body?.password || '');

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailNorm)) {
      return res.status(400).json({ ok: false, error: 'Provide a valid email address.' });
    }

    const existing = await storage.getActiveAdminByIdentifier(emailNorm);
    if (existing) {
      return res.status(409).json({ ok: false, error: 'User already registered in Neon.' });
    }

    const strength = PasswordHasher.validatePasswordStrength(password);
    if (!strength.ok) {
      return res.status(400).json({ ok: false, error: strength.error });
    }

    const created = await storage.upsertAdminPassword({
      username: emailNorm,
      email: emailNorm,
      passwordHash: PasswordHasher.hashPassword(password),
    });

    return res.status(201).json({
      ok: true,
      user: {
        id: created.id,
        username: created.username,
        email: created.email,
        sessionVersion: created.sessionVersion,
        isActive: created.isActive,
        lastLoginAt: created.lastLoginAt,
        passwordUpdatedAt: created.passwordUpdatedAt,
        createdAt: created.createdAt,
      },
    });
  }

  if (action === 'reset-admin-password' && (req.method === 'POST' || req.method === 'PATCH')) {
    const targetAdminId = Number(body?.adminId || 0);
    const newPassword = String(body?.newPassword || '');
    if (!Number.isFinite(targetAdminId) || targetAdminId <= 0) {
      return res.status(400).json({ ok: false, error: 'Invalid adminId.' });
    }

    const strength = PasswordHasher.validatePasswordStrength(newPassword);
    if (!strength.ok) {
      return res.status(400).json({ ok: false, error: strength.error });
    }

    const updated = await storage.updateAdminPasswordHash(
      targetAdminId,
      PasswordHasher.hashPassword(newPassword)
    );
    if (!updated) {
      return res.status(404).json({ ok: false, error: 'User not found.' });
    }

    await AdminCookieSessionManager.invalidateSessionCache(buffer, updated.id);
    await storage.revokeAllRefreshTokensForAdmin(updated.id);
    if (updated.id === authCheck.adminId) {
      const nextSession = await AdminCookieSessionManager.createAuthSessionPair(
        updated,
        storage,
        buffer,
        {
          ipHash: getClientIpHash(req),
          userAgent: String(req.headers['user-agent'] || '').slice(0, 160),
        }
      );
      res.setHeader(
        'Set-Cookie',
        AdminCookieSessionManager.buildSetAuthCookies(
          nextSession.accessToken,
          nextSession.refreshToken
        )
      );
    }
    return res.status(200).json({
      ok: true,
      message: `Password for ${updated.email} reset in Neon and previous sessions revoked.`,
    });
  }

  if (action === 'toggle-admin' && (req.method === 'PATCH' || req.method === 'POST')) {
    const targetAdminId = Number(body?.adminId || 0);
    const isActive = Boolean(body?.isActive);
    if (!Number.isFinite(targetAdminId) || targetAdminId <= 0) {
      return res.status(400).json({ ok: false, error: 'Invalid adminId.' });
    }
    if (targetAdminId === authCheck.adminId && !isActive) {
      return res.status(400).json({ ok: false, error: 'You cannot deactivate your own user.' });
    }

    const updated = await storage.setAdminActiveStatus(targetAdminId, isActive);
    if (!updated) {
      return res.status(404).json({ ok: false, error: 'User not found.' });
    }
    await AdminCookieSessionManager.invalidateSessionCache(buffer, updated.id);
    await storage.revokeAllRefreshTokensForAdmin(updated.id);
    return res.status(200).json({ ok: true, isActive: updated.isActive });
  }

  if (action === 'change-password' && (req.method === 'POST' || req.method === 'PATCH')) {
    const currentPassword = String(body?.currentPassword || '');
    const newPassword = String(body?.newPassword || '');

    const activeUser = await storage.getActiveAdminById(authCheck.adminId);
    if (!activeUser || !PasswordHasher.verifyPassword(currentPassword, activeUser.passwordHash)) {
      return res.status(401).json({ ok: false, error: 'Incorrect current password.' });
    }

    const strength = PasswordHasher.validatePasswordStrength(newPassword);
    if (!strength.ok) {
      return res.status(400).json({ ok: false, error: strength.error });
    }

    const updated = await storage.updateAdminPasswordHash(
      activeUser.id,
      PasswordHasher.hashPassword(newPassword)
    );
    if (!updated) {
      return res.status(500).json({ ok: false, error: 'Failed to update password in Neon.' });
    }

    await AdminCookieSessionManager.invalidateSessionCache(buffer, updated.id);
    await storage.revokeAllRefreshTokensForAdmin(updated.id);
    const nextSession = await AdminCookieSessionManager.createAuthSessionPair(
      updated,
      storage,
      buffer,
      {
        ipHash: getClientIpHash(req),
        userAgent: String(req.headers['user-agent'] || '').slice(0, 160),
      }
    );
    res.setHeader(
      'Set-Cookie',
      AdminCookieSessionManager.buildSetAuthCookies(
        nextSession.accessToken,
        nextSession.refreshToken
      )
    );
    return res.status(200).json({
      ok: true,
      message: 'Your password was updated in Neon and previous sessions invalidated.',
    });
  }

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
      return res.status(400).json({ error: 'Invalid groupId.' });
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
      return res.status(400).json({ error: 'Invalid payload for updating error status.' });
    }
    const updated = await storage.updateErrorGroupStatus(groupId, status);
    return res.status(200).json({ ok: true, group: updated });
  }

  if (action === 'acknowledge-incident' && (req.method === 'PATCH' || req.method === 'POST')) {
    const incidentId = Number(body?.incidentId || 0);
    if (!Number.isFinite(incidentId) || incidentId <= 0) {
      return res.status(400).json({ error: 'Invalid incidentId.' });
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
      return res.status(400).json({ error: 'Invalid settings payload.' });
    }
    const settings = await storage.updateSettings(validated.data);
    return res.status(200).json({ ok: true, settings });
  }

  return res.status(400).json({ error: 'Unknown administrative action.' });
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('X-Content-Type-Options', 'nosniff');

  try {
    return await handleAdmin(req, res);
  } catch (err: unknown) {
    return handleObservatoryHttpError(res, err);
  }
}
