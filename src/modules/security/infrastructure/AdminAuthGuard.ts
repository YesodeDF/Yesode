import type { IncomingMessage } from 'http';
import { UnauthorizedError } from '../domain/exceptions/SecurityErrors.ts';
import { AdminCookieSessionManager } from '../../observatory/infrastructure/security/AdminCookieSessionManager.ts';

export class AdminAuthGuard {
  public static verifyAdminToken(headerValue?: string, req?: IncomingMessage): void {
    if (req && AdminCookieSessionManager.isAuthenticatedRequest(req)) {
      return;
    }

    const expectedSecret = AdminCookieSessionManager.getConfiguredAdminPassword();
    if (!headerValue) {
      throw new UnauthorizedError('Autenticação administrativa ausente.');
    }

    const token = headerValue.startsWith('Bearer ') ? headerValue.substring(7).trim() : headerValue.trim();

    if (!token || !expectedSecret || !AdminCookieSessionManager.verifyPasswordTimingSafe(token, expectedSecret)) {
      throw new UnauthorizedError('Token de autenticação administrativo inválido.');
    }
  }
}
