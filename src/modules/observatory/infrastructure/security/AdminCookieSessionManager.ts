import crypto from 'crypto';
import type { IncomingMessage } from 'http';
import type { IObservatoryStoragePort } from '../../domain/ports/IObservatoryStoragePort.ts';

const COOKIE_NAME = 'yesode_admin_session';
const SESSION_DURATION_MS = 7 * 24 * 60 * 60 * 1000;
const SESSION_DURATION_SEC = 7 * 24 * 60 * 60;

export class AdminCookieSessionManager {
  public static getConfiguredAdminPassword(): string {
    const envPass = (
      process.env.OBSERVATORY_ADMIN_PASSWORD ||
      process.env.ADMIN_SECRET_KEY ||
      process.env.VITE_ADMIN_PASS ||
      ''
    ).trim();

    if (envPass) return envPass;
    if (process.env.NODE_ENV !== 'production' && process.env.VERCEL_ENV !== 'production') {
      return 'yesode2026';
    }
    return '';
  }

  private static getSessionSecret(): string {
    const secret = (
      process.env.OBSERVATORY_SESSION_SECRET ||
      process.env.OBSERVATORY_CRON_SECRET ||
      process.env.OBSERVATORY_ADMIN_PASSWORD ||
      process.env.ADMIN_SECRET_KEY ||
      ''
    ).trim();
    if (secret) return secret;
    if (process.env.NODE_ENV !== 'production' && process.env.VERCEL_ENV !== 'production') {
      return 'yesode-dev-session-secret-not-for-prod';
    }
    return '';
  }

  public static verifyPasswordTimingSafe(input: string, expected: string): boolean {
    if (!input || !expected) return false;
    const h1 = crypto.createHash('sha256').update(input.trim()).digest();
    const h2 = crypto.createHash('sha256').update(expected.trim()).digest();
    return crypto.timingSafeEqual(h1, h2);
  }

  public static createSessionToken(): { token: string; expiresAt: number } {
    const secret = AdminCookieSessionManager.getSessionSecret();
    if (!secret) {
      throw new Error('OBSERVATORY_SESSION_SECRET não configurado em produção.');
    }

    const now = Date.now();
    const payload = {
      role: 'admin',
      iat: now,
      exp: now + SESSION_DURATION_MS,
      jti: crypto.randomBytes(12).toString('hex'),
    };
    const payloadB64 = Buffer.from(JSON.stringify(payload)).toString('base64url');
    const sig = crypto
      .createHmac('sha256', secret)
      .update(payloadB64)
      .digest('base64url');

    return {
      token: `${payloadB64}.${sig}`,
      expiresAt: payload.exp,
    };
  }

  public static verifySessionToken(token?: string): { valid: boolean } {
    const secret = AdminCookieSessionManager.getSessionSecret();
    if (!secret || !token || !token.includes('.')) {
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
      return { valid: true };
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

  public static isAuthenticatedRequest(req: IncomingMessage): boolean {
    const cookies = AdminCookieSessionManager.parseCookies(req.headers.cookie);
    const cookieToken = cookies[COOKIE_NAME];
    if (cookieToken && AdminCookieSessionManager.verifySessionToken(cookieToken).valid) {
      return true;
    }

    const authHeader = req.headers.authorization;
    const configuredPass = AdminCookieSessionManager.getConfiguredAdminPassword();
    if (authHeader && configuredPass) {
      const raw = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : authHeader.trim();
      return AdminCookieSessionManager.verifyPasswordTimingSafe(raw, configuredPass);
    }

    return false;
  }

  public static buildSetCookieHeader(token: string): string {
    const parts = [
      `${COOKIE_NAME}=${encodeURIComponent(token)}`,
      'Path=/',
      'HttpOnly',
      'SameSite=Strict',
      `Max-Age=${SESSION_DURATION_SEC}`,
    ];
    if (process.env.NODE_ENV === 'production') {
      parts.push('Secure');
    }
    return parts.join('; ');
  }

  public static buildClearCookieHeader(): string {
    const parts = [
      `${COOKIE_NAME}=`,
      'Path=/',
      'HttpOnly',
      'SameSite=Strict',
      'Max-Age=0',
      'Expires=Thu, 01 Jan 1970 00:00:00 GMT',
    ];
    if (process.env.NODE_ENV === 'production') {
      parts.push('Secure');
    }
    return parts.join('; ');
  }

  public static async checkLoginRateLimit(
    storage: IObservatoryStoragePort | null,
    ipHash: string
  ): Promise<{ allowed: boolean; retryAfterSeconds: number }> {
    if (!storage) return { allowed: true, retryAfterSeconds: 0 };
    return storage.checkAndIncrementRateLimit(`admin_login:${ipHash}`, 8, 600);
  }
}
