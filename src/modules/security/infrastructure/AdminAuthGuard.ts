import type { IncomingMessage } from 'http';
import { UnauthorizedError } from '../domain/SecurityErrors.ts';
import type { IObservatoryStoragePort, ITelemetryBufferPort } from '../../observatory/domain/ObservatoryPorts.ts';
import { AdminCookieSessionManager } from '../../observatory/infrastructure/security/AdminCookieSessionManager.ts';

export class AdminAuthGuard {
  public static async verifyAdminRequest(
    req: IncomingMessage,
    storage: IObservatoryStoragePort | null,
    buffer?: ITelemetryBufferPort
  ): Promise<{ adminId: number; username: string; email: string }> {
    const auth = await AdminCookieSessionManager.isAuthenticatedRequest(req, storage, buffer);
    if (!auth.authenticated || !auth.adminId) {
      throw new UnauthorizedError('Missing or invalid administrative authentication.');
    }
    return {
      adminId: auth.adminId,
      username: auth.username || auth.email || 'admin',
      email: auth.email || '',
    };
  }
}
