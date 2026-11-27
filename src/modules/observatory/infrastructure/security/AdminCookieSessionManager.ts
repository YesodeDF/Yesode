import crypto from 'crypto';
import type { IncomingMessage } from 'http';
import type { AdminUserRecord } from '../../domain/entities/ObservatoryTypes.ts';
import type { IObservatoryStoragePort } from '../../domain/ObservatoryPorts.ts';
import type { ITelemetryBufferPort } from '../../domain/ObservatoryPorts.ts';
import { PasswordHasher } from './PasswordHasher.ts';

const LEGACY_COOKIE_NAME = 'yesode_admin_session';
const HOST_COOKIE_NAME = '__Host-yesode_admin_session';
const SESSION_DURATION_MS = 7 * 24 * 60 * 60 * 1000;
const SESSION_DURATION_SEC = 7 * 24 * 60 * 60;
// Precomputed 64-byte dummy scrypt hash used to equalize timing when a user does not exist.
const DUMMY_SCRYPT_HASH = `scrypt$00000000000000000000000000000000$${'00'.repeat(64)}`;

function isSecureCookieContext(): boolean {
  return Boolean(
    process.env.VERCEL ||
      process.env.VERCEL_ENV ||
      process.env.NODE_ENV === 'production'
  );
}

function getActiveCookieName(): string {
  return isSecureCookieContext() ? HOST_COOKIE_NAME : LEGACY_COOKIE_NAME;
}

interface CachedAdminSessionMeta {
  id: number;
  sessionVersion: number;
  email: string;
}

let cachedSigningSecret: string | null = null;

function svCacheKey(adminId: number): string {
  return `admin_active_sv_v2:${adminId}`;
}

export class AdminCookieSessionManager {
  private static async resolveSessionSecret(
    storage: IObservatoryStoragePort | null
  ): Promise<string> {
    const envSecret = (process.env.OBSERVATORY_SESSION_SECRET || '').trim();
    if (envSecret.length >= 32) {
      return envSecret;
    }

    if (cachedSigningSecret) {
      return cachedSigningSecret;
    }

    if (!storage) {
      return '';
    }

    const dbSecret = await storage.getOrCreateSecuritySecret('admin_session_secret', () =>
      crypto.randomBytes(32).toString('hex')
    );
    cachedSigningSecret = dbSecret;
    return dbSecret;
  }

  public static async verifyAdminCredentials(
    storage: IObservatoryStoragePort,
    identifier: string,
    providedPassword: string
  ): Promise<{ ok: boolean; admin: AdminUserRecord | null; setupRequired: boolean }> {
    const hasAny = await storage.hasActiveAdminUser();
    if (!hasAny) {
      return { ok: false, admin: null, setupRequired: true };
    }

    const admin = await storage.getActiveAdminByIdentifier(identifier);
    if (!admin) {
      PasswordHasher.verifyPassword(providedPassword || 'dummy', DUMMY_SCRYPT_HASH);
      return { ok: false, admin: null, setupRequired: false };
    }

    const ok = PasswordHasher.verifyPassword(providedPassword, admin.passwordHash);
    return { ok, admin: ok ? admin : null, setupRequired: false };
  }

  public static async verifyAdminPassword(
    storage: IObservatoryStoragePort,
    providedPassword: string,
    identifier = 'admin'
  ): Promise<{ ok: boolean; admin: AdminUserRecord | null; setupRequired: boolean }> {
    return AdminCookieSessionManager.verifyAdminCredentials(storage, identifier, providedPassword);
  }

  public static async createSessionToken(
    admin: Pick<AdminUserRecord, 'id' | 'username' | 'email' | 'sessionVersion'>,
    storage: IObservatoryStoragePort | null,
    buffer?: ITelemetryBufferPort
  ): Promise<{ token: string; expiresAt: number }> {
    const secret = await AdminCookieSessionManager.resolveSessionSecret(storage);
    if (!secret) {
      throw new Error(
        'Session signing secret unavailable (Neon DB or OBSERVATORY_SESSION_SECRET).'
      );
    }

    if (buffer && buffer.backendKind === 'upstash_redis') {
      await buffer
        .setCachedJson<CachedAdminSessionMeta>(
          svCacheKey(admin.id),
          { id: admin.id, sessionVersion: admin.sessionVersion, email: admin.email },
          60
        )
        .catch(() => {});
    }

    const now = Date.now();
    const payload = {
      sub: admin.id,
      username: admin.username,
      email: admin.email,
      role: 'admin',
      sv: admin.sessionVersion,
      iat: now,
      exp: now + SESSION_DURATION_MS,
      jti: crypto.randomBytes(12).toString('hex'),
    };
    const payloadB64 = Buffer.from(JSON.stringify(payload)).toString('base64url');
    const sig = crypto.createHmac('sha256', secret).update(payloadB64).digest('base64url');

    return {
      token: `${payloadB64}.${sig}`,
      expiresAt: payload.exp,
    };
  }

  public static async invalidateSessionCache(
    buffer: ITelemetryBufferPort | undefined,
    adminId: number
  ): Promise<void> {
    if (buffer && buffer.backendKind === 'upstash_redis') {
      await buffer
        .setCachedJson<CachedAdminSessionMeta>(
          svCacheKey(adminId),
          { id: adminId, sessionVersion: -1, email: '' },
          5
        )
        .catch(() => {});
    }
  }

  public static async verifySessionToken(
    token: string | undefined,
    storage: IObservatoryStoragePort | null,
    buffer?: ITelemetryBufferPort
  ): Promise<{ valid: boolean; adminId?: number; username?: string; email?: string }> {
    if (!token || !token.includes('.') || !storage) {
      return { valid: false };
    }

    const secret = await AdminCookieSessionManager.resolveSessionSecret(storage);
    if (!secret) {
      return { valid: false };
    }

    const [payloadB64, signature] = token.split('.');
    if (!payloadB64 || !signature) return { valid: false };

    const expectedSig = crypto
      .createHmac('sha256', secret)
      .update(payloadB64)
      .digest('base64url');

    const a = Buffer.from(signature, 'utf8');
    const b = Buffer.from(expectedSig, 'utf8');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return { valid: false };
    }

    try {
      const payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
      if (payload.role !== 'admin') return { valid: false };
      if (typeof payload.exp !== 'number' || Date.now() > payload.exp) {
        return { valid: false };
      }

      const tokenSub = Number(payload.sub);
      const tokenSv = Number(payload.sv);
      if (!Number.isFinite(tokenSub) || !Number.isFinite(tokenSv)) {
        return { valid: false };
      }

      if (buffer && buffer.backendKind === 'upstash_redis') {
        const cached = await buffer
          .getCachedJson<CachedAdminSessionMeta>(svCacheKey(tokenSub))
          .catch(() => null);
        if (cached && cached.id === tokenSub && cached.sessionVersion === tokenSv) {
          return {
            valid: true,
            adminId: tokenSub,
            username: String(payload.username || cached.email),
            email: cached.email || String(payload.email || ''),
          };
        }
      }

      const activeAdmin = await storage.getActiveAdminById(tokenSub);
      if (!activeAdmin || !activeAdmin.isActive) {
        return { valid: false };
      }
      if (activeAdmin.id !== tokenSub || activeAdmin.sessionVersion !== tokenSv) {
        return { valid: false };
      }

      if (buffer && buffer.backendKind === 'upstash_redis') {
        await buffer
          .setCachedJson<CachedAdminSessionMeta>(
            svCacheKey(activeAdmin.id),
            {
              id: activeAdmin.id,
              sessionVersion: activeAdmin.sessionVersion,
              email: activeAdmin.email,
            },
            60
          )
          .catch(() => {});
      }

      return {
        valid: true,
        adminId: activeAdmin.id,
        username: activeAdmin.username,
        email: activeAdmin.email,
      };
    } catch {
      return { valid: false };
    }
  }

  public static parseCookies(cookieHeader = ''): Record<string, string> {
    const result: Record<string, string> = {};
    if (!cookieHeader) return result;
    for (const part of cookieHeader.split(';')) {
      const idx = part.indexOf('=');
      if (idx > -1) {
        const k = part.slice(0, idx).trim();
        const v = part.slice(idx + 1).trim();
        try {
          result[k] = decodeURIComponent(v);
        } catch {
          result[k] = v;
        }
      }
    }
    return result;
  }

  public static verifyOriginForMutation(req: IncomingMessage): boolean {
    const method = (req.method || 'GET').toUpperCase();
    if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
      return true;
    }

    const hostHeader = (req.headers['x-forwarded-host'] || req.headers.host || '') as string;
    const host = hostHeader.split(',')[0]?.trim().toLowerCase();
    if (!host) return true;

    const origin = req.headers.origin as string | undefined;
    const referer = req.headers.referer as string | undefined;
    if (!origin && !referer) {
      const fetchSite = req.headers['sec-fetch-site'] as string | undefined;
      return !fetchSite || fetchSite === 'same-origin' || fetchSite === 'none';
    }

    try {
      const parsed = new URL(origin || referer || '');
      return parsed.host.toLowerCase() === host;
    } catch {
      return false;
    }
  }

  public static async isAuthenticatedRequest(
    req: IncomingMessage,
    storage: IObservatoryStoragePort | null,
    buffer?: ITelemetryBufferPort
  ): Promise<{ authenticated: boolean; adminId?: number; username?: string; email?: string }> {
    if (!storage) return { authenticated: false };

    const cookies = AdminCookieSessionManager.parseCookies(req.headers.cookie);
    const cookieToken = cookies[HOST_COOKIE_NAME] || cookies[LEGACY_COOKIE_NAME];
    if (cookieToken) {
      const verified = await AdminCookieSessionManager.verifySessionToken(
        cookieToken,
        storage,
        buffer
      );
      if (verified.valid) {
        return {
          authenticated: true,
          adminId: verified.adminId,
          username: verified.username,
          email: verified.email,
        };
      }
    }

    return { authenticated: false };
  }

  public static buildSetCookieHeader(token: string): string {
    const secure = isSecureCookieContext();
    const parts = [
      `${getActiveCookieName()}=${encodeURIComponent(token)}`,
      'Path=/',
      'HttpOnly',
      'SameSite=Strict',
      `Max-Age=${SESSION_DURATION_SEC}`,
    ];
    if (secure) {
      parts.push('Secure');
    }
    return parts.join('; ');
  }

  public static buildClearCookieHeader(): string {
    const secure = isSecureCookieContext();
    const parts = [
      `${getActiveCookieName()}=`,
      'Path=/',
      'HttpOnly',
      'SameSite=Strict',
      'Max-Age=0',
      'Expires=Thu, 01 Jan 1970 00:00:00 GMT',
    ];
    if (secure) {
      parts.push('Secure');
    }
    return parts.join('; ');
  }

  public static async checkLoginRateLimit(
    storage: IObservatoryStoragePort | null,
    buffer: ITelemetryBufferPort | undefined,
    ipHash: string
  ): Promise<{ allowed: boolean; retryAfterSeconds: number }> {
    const key = `admin_login:${ipHash}`;
    if (buffer && buffer.backendKind === 'upstash_redis') {
      return buffer.checkAndIncrementRateLimit(key, 8, 600);
    }
    if (!storage) return { allowed: true, retryAfterSeconds: 0 };
    return storage.checkAndIncrementRateLimit(key, 8, 600);
  }

  public static async checkIdentifierLoginRateLimit(
    storage: IObservatoryStoragePort | null,
    buffer: ITelemetryBufferPort | undefined,
    identifier: string
  ): Promise<{ allowed: boolean; retryAfterSeconds: number }> {
    const idHash = crypto
      .createHash('sha256')
      .update((identifier || '').trim().toLowerCase())
      .digest('hex')
      .slice(0, 24);
    const key = `admin_login_id:${idHash}`;
    if (buffer && buffer.backendKind === 'upstash_redis') {
      return buffer.checkAndIncrementRateLimit(key, 8, 600);
    }
    if (!storage) return { allowed: true, retryAfterSeconds: 0 };
    return storage.checkAndIncrementRateLimit(key, 8, 600);
  }
}
