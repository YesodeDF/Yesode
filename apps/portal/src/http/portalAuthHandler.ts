import type { VercelRequest, VercelResponse } from '@vercel/node';
import { InMemoryRateLimiter, RateLimitExceededError, resolveClientIp } from '@yesode/shared/http-security';
import { createPortalNeonSqlRunner } from '../db/PortalDb.ts';
import { ensurePortalSchema } from '../db/PortalSchemaBootstrap.ts';
import { PortalAuthService } from '../auth/PortalAuthService.ts';
import { PortalNotificationService } from '../notifications/PortalNotificationService.ts';
import {
  authenticatePortalRequest,
  buildPortalAuthCookies,
  buildPortalClearCookies,
  isPortalCsrfSafe,
  parseCookieHeader,
  PORTAL_REFRESH_COOKIE,
} from '../security/PortalAuthGuard.ts';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive, nosnippet');

  const action = String(req.query.action || '').trim();
  const ip = resolveClientIp(req);

  if (req.method === 'POST' && !isPortalCsrfSafe(req.headers)) {
    return res.status(403).json({ error: 'Cross-site request blocked.' });
  }

  try {
    const sql = createPortalNeonSqlRunner();
    await ensurePortalSchema(sql);
    const authService = new PortalAuthService(sql);

    if (req.method === 'GET' && action === 'me') {
      const session = await authenticatePortalRequest(sql, req.headers.cookie);
      if (!session) {
        return res.status(401).json({ error: 'Not authenticated.' });
      }
      return res.status(200).json({ user: session });
    }

    if (req.method === 'POST') {
      InMemoryRateLimiter.getInstance().check(ip, 'portal_auth', 15, 60);

      const body = (typeof req.body === 'object' && req.body ? req.body : {}) as Record<string, unknown>;

      if (action === 'activate') {
        const email = String(body.email || '');
        const activationCode = String(body.activationCode || '');
        const password = String(body.password || '');
        const fullName = typeof body.fullName === 'string' ? body.fullName : undefined;
        if (!email || !activationCode || !password) {
          return res.status(400).json({ error: 'E-mail, codigo de ativacao e senha sao obrigatorios.' });
        }
        const result = await authService.activateWithCode({
          email,
          activationCode,
          password,
          fullName,
        });
        res.setHeader('Set-Cookie', buildPortalAuthCookies(result.accessToken, result.refreshToken));
        return res.status(200).json({ user: result.user });
      }

      if (action === 'login') {
        const email = String(body.email || '');
        const password = String(body.password || '');
        if (!email || !password) {
          return res.status(400).json({ error: 'E-mail e senha sao obrigatorios.' });
        }
        const result = await authService.loginWithPassword(email, password);
        res.setHeader('Set-Cookie', buildPortalAuthCookies(result.accessToken, result.refreshToken));
        return res.status(200).json({ user: result.user });
      }

      if (action === 'accept-invite') {
        const token = String(body.token || '');
        const fullName = typeof body.fullName === 'string' ? body.fullName : undefined;
        if (!token) return res.status(400).json({ error: 'Invitation token is required.' });
        const result = await authService.acceptInvitation(token, fullName);
        res.setHeader('Set-Cookie', buildPortalAuthCookies(result.accessToken, result.refreshToken));
        return res.status(200).json({ user: result.user });
      }

      if (action === 'request-magic-link') {
        const email = String(body.email || '');
        if (!email.includes('@')) return res.status(400).json({ error: 'Valid email is required.' });
        const issued = await authService.requestMagicLink(email);
        if (issued.sent && issued.rawToken && issued.companyId && issued.email) {
          const notif = new PortalNotificationService(sql);
          const portalOrigin = process.env.PORTAL_PUBLIC_URL?.trim() || 'https://portal.yesode.com';
          await notif.enqueueAndSend({
            companyId: issued.companyId,
            recipientEmail: issued.email,
            eventType: 'magic_link',
            subject: 'Seu link seguro de acesso ao Yesode Portal',
            targetPath: '/login',
            dedupKey: `magic_link:${issued.email}:${Date.now()}`,
            authTokenUrl: `${portalOrigin}/login?magic=${encodeURIComponent(issued.rawToken)}`,
          });
        }
        // Always return generic 200 to prevent email enumeration
        return res.status(200).json({
          ok: true,
          message: 'Se o e-mail estiver ativo no Portal, enviaremos um link de acesso.',
        });
      }

      if (action === 'verify-magic-link') {
        const token = String(body.token || '');
        if (!token) return res.status(400).json({ error: 'Magic link token is required.' });
        const result = await authService.verifyMagicLink(token);
        res.setHeader('Set-Cookie', buildPortalAuthCookies(result.accessToken, result.refreshToken));
        return res.status(200).json({ user: result.user });
      }

      if (action === 'refresh') {
        const cookies = parseCookieHeader(req.headers.cookie);
        const rawRefresh = cookies[PORTAL_REFRESH_COOKIE];
        if (!rawRefresh) return res.status(401).json({ error: 'Refresh token missing.' });
        const result = await authService.rotateRefreshToken(rawRefresh);
        res.setHeader('Set-Cookie', buildPortalAuthCookies(result.accessToken, result.refreshToken));
        return res.status(200).json({ user: result.user });
      }

      if (action === 'admin-login') {
        const identifier = String(body.email || body.identifier || '');
        const password = String(body.password || '');
        const companyId = body.companyId != null ? Number(body.companyId) : undefined;
        if (!identifier || !password) {
          return res.status(400).json({ error: 'E-mail/usuário e senha de administrador são obrigatórios.' });
        }
        const result = await authService.loginAsAdminPreview(identifier, password, companyId);
        res.setHeader('Set-Cookie', buildPortalAuthCookies(result.accessToken, result.refreshToken));
        return res.status(200).json({ user: result.user });
      }

      if (action === 'admin-preview-exchange') {
        const token = String(body.token || '');
        if (!token) {
          return res.status(400).json({ error: 'Token de preview administrativo é obrigatório.' });
        }
        const result = await authService.exchangeAdminPreviewToken(token);
        res.setHeader('Set-Cookie', buildPortalAuthCookies(result.accessToken, result.refreshToken));
        return res.status(200).json({ user: result.user });
      }

      if (action === 'admin-switch-company') {
        const session = await authenticatePortalRequest(sql, req.headers.cookie);
        if (!session || !session.isAdminPreview) {
          return res.status(403).json({ error: 'Apenas sessões em Modo Administrador podem trocar de empresa.' });
        }
        const targetCompanyId = Number(body.companyId);
        if (!Number.isInteger(targetCompanyId) || targetCompanyId <= 0) {
          return res.status(400).json({ error: 'Informe um ID de empresa válido.' });
        }
        const result = await authService.switchAdminPreviewCompany(
          { id: session.userId, email: session.email, sessionVersion: session.sessionVersion },
          targetCompanyId
        );
        res.setHeader('Set-Cookie', buildPortalAuthCookies(result.accessToken, result.refreshToken));
        return res.status(200).json({ user: result.user });
      }

      if (action === 'logout') {
        const session = await authenticatePortalRequest(sql, req.headers.cookie);
        const cookies = parseCookieHeader(req.headers.cookie);
        if (session) {
          await authService.logout(
            session.userId,
            session.companyId,
            cookies[PORTAL_REFRESH_COOKIE],
            Boolean(session.isAdminPreview)
          );
        }
        res.setHeader('Set-Cookie', buildPortalClearCookies());
        return res.status(200).json({ ok: true });
      }
    }

    return res.status(400).json({ error: 'Unsupported auth action.' });
  } catch (err) {
    if (err instanceof RateLimitExceededError) {
      return res.status(429).json({ error: err.message });
    }
    const msg = err instanceof Error ? err.message : 'Authentication error.';
    return res.status(401).json({ error: msg });
  }
}
