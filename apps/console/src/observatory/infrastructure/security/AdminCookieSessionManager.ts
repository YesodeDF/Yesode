import { resolveAdminBinding } from '../../../auth/bff/AdminBinding.ts';
import crypto from 'crypto';
import type { IncomingMessage } from 'http';
import { isOidcEnabled, resolveOidcSession } from '../../../auth/bff/authBffHandlers.ts';
import { verifyGatewayInternalRequest } from '../../../auth/bff/GatewayJwtVerifier.ts';
import type { AdminUserRecord } from '../../domain/entities/ObservatoryTypes.ts';
import type { IObservatoryStoragePort } from '../../domain/ObservatoryPorts.ts';
import type { ITelemetryBufferPort } from '../../domain/ObservatoryPorts.ts';
import { PasswordHasher } from './PasswordHasher.ts';

const LEGACY_COOKIE_NAME = 'yesode_admin_session';
const HOST_COOKIE_NAME = '__Host-yesode_admin_session';
const ACCESS_COOKIE_LOCAL = 'yesode_access';
const ACCESS_COOKIE_HOST = '__Host-yesode_access';
const REFRESH_COOKIE_LOCAL = 'yesode_refresh';
const REFRESH_COOKIE_HOST = '__Secure-yesode_refresh';
const LEGACY_HOST_REFRESH_COOKIE = '__Host-yesode_refresh';

const ACCESS_DURATION_MS = 15 * 60 * 1000;
const ACCESS_DURATION_SEC = 15 * 60;
const REFRESH_DURATION_MS = 7 * 24 * 60 * 60 * 1000;
const REFRESH_DURATION_SEC = 7 * 24 * 60 * 60;
const JWT_HEADER_B64 = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
// Precomputed 64-byte dummy scrypt hash used to equalize timing when a user does not exist.
const DUMMY_SCRYPT_HASH = `scrypt$00000000000000000000000000000000$${'00'.repeat(64)}`;

function isSecureCookieContext(): boolean {
  return Boolean(
    process.env.VERCEL ||
      process.env.VERCEL_ENV ||
      process.env.NODE_ENV === 'production'
  );
}

function getAccessCookieName(): string {
  return isSecureCookieContext() ? ACCESS_COOKIE_HOST : ACCESS_COOKIE_LOCAL;
}

function getRefreshCookieName(): string {
  return isSecureCookieContext() ? REFRESH_COOKIE_HOST : REFRESH_COOKIE_LOCAL;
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
      iat: Math.floor(now / 1000),
      exp: Math.floor((now + ACCESS_DURATION_MS) / 1000),
      jti: crypto.randomBytes(12).toString('hex'),
    };
    const payloadB64 = Buffer.from(JSON.stringify(payload)).toString('base64url');
    const signingInput = `${JWT_HEADER_B64}.${payloadB64}`;
    const sig = crypto.createHmac('sha256', secret).update(signingInput).digest('base64url');

    return {
      token: `${signingInput}.${sig}`,
      expiresAt: now + ACCESS_DURATION_MS,
    };
  }

  public static hashRefreshToken(rawToken: string): string {
    return crypto.createHash('sha256').update(rawToken).digest('hex');
  }

  public static async createAuthSessionPair(
    admin: Pick<AdminUserRecord, 'id' | 'username' | 'email' | 'sessionVersion'>,
    storage: IObservatoryStoragePort,
    buffer?: ITelemetryBufferPort,
    meta?: { ipHash?: string | null; userAgent?: string | null }
  ): Promise<{
    accessToken: string;
    accessExpiresAt: number;
    refreshToken: string;
    refreshExpiresAt: string;
    familyId: string;
  }> {
    const access = await AdminCookieSessionManager.createSessionToken(admin, storage, buffer);
    const refreshToken = crypto.randomBytes(32).toString('base64url');
    const tokenHash = AdminCookieSessionManager.hashRefreshToken(refreshToken);
    const familyId = crypto.randomBytes(16).toString('hex');
    const refreshExpiresAt = new Date(Date.now() + REFRESH_DURATION_MS).toISOString();

    await storage.createRefreshToken({
      adminId: admin.id,
      familyId,
      tokenHash,
      expiresAt: refreshExpiresAt,
      ipHash: meta?.ipHash ?? null,
      userAgent: meta?.userAgent ?? null,
    });

    return {
      accessToken: access.token,
      accessExpiresAt: access.expiresAt,
      refreshToken,
      refreshExpiresAt,
      familyId,
    };
  }

  public static async rotateRefreshSession(
    rawRefreshToken: string | undefined,
    storage: IObservatoryStoragePort,
    buffer?: ITelemetryBufferPort,
    meta?: { ipHash?: string | null; userAgent?: string | null }
  ): Promise<
    | {
        ok: true;
        admin: AdminUserRecord;
        accessToken: string;
        accessExpiresAt: number;
        refreshToken: string;
        refreshExpiresAt: string;
      }
    | {
        ok: false;
        reason: 'missing' | 'not_found' | 'reuse_detected' | 'revoked' | 'expired' | 'inactive';
      }
  > {
    if (!rawRefreshToken) {
      return { ok: false, reason: 'missing' };
    }

    const oldHash = AdminCookieSessionManager.hashRefreshToken(rawRefreshToken);
    const existing = await storage.getRefreshTokenByHash(oldHash);
    if (!existing) {
      return { ok: false, reason: 'not_found' };
    }

    if (existing.rotatedAt) {
      // Reuse of an already-rotated refresh token signals theft: revoke the entire family.
      await storage.revokeRefreshTokenFamily(existing.familyId);
      await AdminCookieSessionManager.invalidateSessionCache(buffer, existing.adminId);
      return { ok: false, reason: 'reuse_detected' };
    }

    if (existing.revokedAt) {
      return { ok: false, reason: 'revoked' };
    }

    if (Date.parse(existing.expiresAt) <= Date.now()) {
      return { ok: false, reason: 'expired' };
    }

    const admin = await storage.getActiveAdminById(existing.adminId);
    if (!admin || !admin.isActive) {
      await storage.revokeRefreshTokenFamily(existing.familyId);
      await AdminCookieSessionManager.invalidateSessionCache(buffer, existing.adminId);
      return { ok: false, reason: 'inactive' };
    }

    const nextRawRefresh = crypto.randomBytes(32).toString('base64url');
    const nextHash = AdminCookieSessionManager.hashRefreshToken(nextRawRefresh);
    const nextExpiresAt = new Date(Date.now() + REFRESH_DURATION_MS).toISOString();

    const rotated = await storage.rotateRefreshToken({
      oldTokenHash: oldHash,
      newTokenHash: nextHash,
      newExpiresAt: nextExpiresAt,
      ipHash: meta?.ipHash ?? null,
      userAgent: meta?.userAgent ?? null,
    });

    if (!rotated) {
      await storage.revokeRefreshTokenFamily(existing.familyId);
      await AdminCookieSessionManager.invalidateSessionCache(buffer, existing.adminId);
      return { ok: false, reason: 'reuse_detected' };
    }

    const access = await AdminCookieSessionManager.createSessionToken(admin, storage, buffer);
    return {
      ok: true,
      admin,
      accessToken: access.token,
      accessExpiresAt: access.expiresAt,
      refreshToken: nextRawRefresh,
      refreshExpiresAt: nextExpiresAt,
    };
  }

  public static getRefreshTokenFromRequest(req: IncomingMessage): string | undefined {
    const cookies = AdminCookieSessionManager.parseCookies(req.headers.cookie);
    return (
      cookies[REFRESH_COOKIE_HOST] ||
      cookies[REFRESH_COOKIE_LOCAL] ||
      cookies[LEGACY_HOST_REFRESH_COOKIE]
    );
  }

  public static async revokeRefreshSessionFromRequest(
    req: IncomingMessage,
    storage: IObservatoryStoragePort | null,
    buffer?: ITelemetryBufferPort
  ): Promise<void> {
    if (!storage) return;
    const raw = AdminCookieSessionManager.getRefreshTokenFromRequest(req);
    if (!raw) return;
    const rec = await storage.getRefreshTokenByHash(AdminCookieSessionManager.hashRefreshToken(raw));
    if (rec) {
      await storage.revokeRefreshTokenFamily(rec.familyId);
      await AdminCookieSessionManager.invalidateSessionCache(buffer, rec.adminId);
    }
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

    const segments = token.split('.');
    let signingInput = '';
    let payloadB64 = '';
    let signature = '';

    if (segments.length === 3) {
      // Standard JWT HS256 (header.payload.signature)
      const [headerB64, bodyB64, sig] = segments;
      if (!headerB64 || !bodyB64 || !sig) return { valid: false };
      try {
        const header = JSON.parse(Buffer.from(headerB64, 'base64url').toString('utf8'));
        if (header.alg !== 'HS256') return { valid: false };
      } catch {
        return { valid: false };
      }
      signingInput = `${headerB64}.${bodyB64}`;
      payloadB64 = bodyB64;
      signature = sig;
    } else if (segments.length === 2) {
      // Legacy 2-part HMAC format
      const [bodyB64, sig] = segments;
      if (!bodyB64 || !sig) return { valid: false };
      signingInput = bodyB64;
      payloadB64 = bodyB64;
      signature = sig;
    } else {
      return { valid: false };
    }

    const expectedSig = crypto
      .createHmac('sha256', secret)
      .update(signingInput)
      .digest('base64url');

    const a = Buffer.from(signature, 'utf8');
    const b = Buffer.from(expectedSig, 'utf8');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return { valid: false };
    }

    try {
      const payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
      if (payload.role !== 'admin') return { valid: false };
      // Support both JWT numericDate (seconds) and legacy ms timestamps
      const expMs = typeof payload.exp === 'number'
        ? (payload.exp < 1e12 ? payload.exp * 1000 : payload.exp)
        : 0;
      if (!expMs || Date.now() > expMs) {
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
      const requestedWith = String(req.headers['x-requested-with'] || '');
      return fetchSite === 'same-origin' || requestedWith === 'yesode-admin';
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
    if (isOidcEnabled()) {
      if (!storage) return { authenticated: false };
      try {
        const authorization = req.headers.authorization;
        let adminId: number | null;
        if (authorization !== undefined) {
          const claims = await verifyGatewayInternalRequest(req, 'console.access');
          adminId = resolveAdminBinding(claims.iss, claims.sub);
        } else {
          const oidc = await resolveOidcSession(req);
          if (!oidc.authenticated || !oidc.issuer || !oidc.subject ||
              !oidc.scopes?.includes('console.access')) return { authenticated: false };
          adminId = resolveAdminBinding(oidc.issuer, oidc.subject);
        }
        if (adminId === null) return { authenticated: false };
        const admin = await storage.getActiveAdminById(adminId);
        if (!admin?.isActive || admin.id !== adminId) return { authenticated: false };
        return { authenticated: true, adminId, username: admin.username, email: admin.email };
      } catch {
        return { authenticated: false };
      }
    }

    if (!storage) return { authenticated: false };

    const cookies = AdminCookieSessionManager.parseCookies(req.headers.cookie);
    const cookieToken =
      cookies[ACCESS_COOKIE_HOST] ||
      cookies[ACCESS_COOKIE_LOCAL] ||
      cookies[HOST_COOKIE_NAME] ||
      cookies[LEGACY_COOKIE_NAME];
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

  public static buildSetAuthCookies(accessToken: string, refreshToken: string): string[] {
    const secure = isSecureCookieContext();
    const accessName = getAccessCookieName();
    const refreshName = getRefreshCookieName();
    const secureFlag = secure ? '; Secure' : '';

    return [
      `${accessName}=${encodeURIComponent(accessToken)}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${ACCESS_DURATION_SEC}${secureFlag}`,
      `${refreshName}=${encodeURIComponent(refreshToken)}; Path=/api/observatory/admin; HttpOnly; SameSite=Strict; Max-Age=${REFRESH_DURATION_SEC}${secureFlag}`,
    ];
  }

  public static buildClearAuthCookies(): string[] {
    const secure = isSecureCookieContext();
    const secureFlag = secure ? '; Secure' : '';
    const expired = 'Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT';
    return [
      `${ACCESS_COOKIE_HOST}=; Path=/; HttpOnly; SameSite=Strict; ${expired}${secureFlag}`,
      `${ACCESS_COOKIE_LOCAL}=; Path=/; HttpOnly; SameSite=Strict; ${expired}${secureFlag}`,
      `${REFRESH_COOKIE_HOST}=; Path=/api/observatory/admin; HttpOnly; SameSite=Strict; ${expired}${secureFlag}`,
      `${REFRESH_COOKIE_LOCAL}=; Path=/api/observatory/admin; HttpOnly; SameSite=Strict; ${expired}${secureFlag}`,
      `${LEGACY_HOST_REFRESH_COOKIE}=; Path=/api/observatory/admin; HttpOnly; SameSite=Strict; ${expired}${secureFlag}`,
      `${LEGACY_HOST_REFRESH_COOKIE}=; Path=/; HttpOnly; SameSite=Strict; ${expired}${secureFlag}`,
      `${HOST_COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Strict; ${expired}${secureFlag}`,
      `${LEGACY_COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Strict; ${expired}${secureFlag}`,
    ];
  }

  public static buildSetCookieHeader(token: string): string {
    const secure = isSecureCookieContext();
    const parts = [
      `${getAccessCookieName()}=${encodeURIComponent(token)}`,
      'Path=/',
      'HttpOnly',
      'SameSite=Strict',
      `Max-Age=${ACCESS_DURATION_SEC}`,
    ];
    if (secure) {
      parts.push('Secure');
    }
    return parts.join('; ');
  }

  public static buildClearCookieHeader(): string {
    const secure = isSecureCookieContext();
    const parts = [
      `${getAccessCookieName()}=`,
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
