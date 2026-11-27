import type { IncomingMessage } from 'http';
import { UnauthorizedError } from '../domain/exceptions/SecurityErrors.ts';
import type { IObservatoryStoragePort } from '../../observatory/domain/ports/IObservatoryStoragePort.ts';
import type { ITelemetryBufferPort } from '../../observatory/domain/ports/ITelemetryBufferPort.ts';
import { AdminCookieSessionManager } from '../../observatory/infrastructure/security/AdminCookieSessionManager.ts';

export class AdminAuthGuard {
  public static async verifyAdminRequest(
    req: IncomingMessage,
    storage: IObservatoryStoragePort | null,
    buffer?: ITelemetryBufferPort
  ): Promise<{ adminId: number; username: string; email: string }> {
    const auth = await AdminCookieSessionManager.isAuthenticatedRequest(req, storage, buffer);
    if (!auth.authenticated || !auth.adminId) {
      throw new UnauthorizedError('Autenticação administrativa ausente ou inválida.');
    }
    return {
      adminId: auth.adminId,
      username: auth.username || auth.email || 'admin',
      email: auth.email || '',
    };
  }
}
