import crypto from 'crypto';
import type { ServiceSlug } from '../../domain/entities/ObservatoryTypes.ts';

const TOKEN_TTL_SECONDS = 6 * 60 * 60;

interface CollectTokenPayload {
  svc: ServiceSlug;
  org: string;
  uah: string;
  exp: number;
}

export class CollectTokenManager {
  public static getSecret(): string {
    return (
      process.env.OBSERVATORY_VISITOR_SECRET ||
      process.env.OBSERVATORY_SESSION_SECRET ||
      ''
    ).trim();
  }

  public static hashOrigin(origin: string): string {
    return crypto
      .createHash('sha256')
      .update(origin.trim().toLowerCase())
      .digest('hex')
      .slice(0, 16);
  }

  public static hashUserAgent(userAgent: string): string {
    return crypto
      .createHash('sha256')
      .update(userAgent.trim())
      .digest('hex')
      .slice(0, 16);
  }

  public static issueToken(params: {
    serviceSlug: ServiceSlug;
    origin: string;
    userAgent: string;
    ttlSeconds?: number;
    nowSeconds?: number;
  }): { token: string; expiresAt: number } | null {
    const secret = CollectTokenManager.getSecret();
    if (!secret) return null;

    const nowSec = params.nowSeconds ?? Math.floor(Date.now() / 1000);
    const exp = nowSec + (params.ttlSeconds ?? TOKEN_TTL_SECONDS);
    const payload: CollectTokenPayload = {
      svc: params.serviceSlug,
      org: CollectTokenManager.hashOrigin(params.origin),
      uah: CollectTokenManager.hashUserAgent(params.userAgent),
      exp,
    };

    const payloadB64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
    const sig = crypto.createHmac('sha256', secret).update(payloadB64).digest('base64url');
    return {
      token: `${payloadB64}.${sig}`,
      expiresAt: exp * 1000,
    };
  }

  public static verifyToken(params: {
    token: string | undefined;
    serviceSlug: ServiceSlug;
    origin: string;
    userAgent: string;
    nowSeconds?: number;
  }): { valid: boolean; reason?: string } {
    const secret = CollectTokenManager.getSecret();
    if (!secret) {
      return { valid: false, reason: 'collector_secret_missing' };
    }

    const token = (params.token || '').trim();
    if (!token || !token.includes('.')) {
      return { valid: false, reason: 'collect_token_missing' };
    }

    const [payloadB64, signature] = token.split('.');
    if (!payloadB64 || !signature) {
      return { valid: false, reason: 'collect_token_malformed' };
    }

    const expectedSig = crypto
      .createHmac('sha256', secret)
      .update(payloadB64)
      .digest('base64url');

    const a = Buffer.from(signature, 'utf8');
    const b = Buffer.from(expectedSig, 'utf8');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return { valid: false, reason: 'collect_token_invalid_signature' };
    }

    try {
      const payload = JSON.parse(
        Buffer.from(payloadB64, 'base64url').toString('utf8')
      ) as CollectTokenPayload;
      const nowSec = params.nowSeconds ?? Math.floor(Date.now() / 1000);

      if (typeof payload.exp !== 'number' || nowSec > payload.exp) {
        return { valid: false, reason: 'collect_token_expired' };
      }
      if (payload.svc !== params.serviceSlug) {
        return { valid: false, reason: 'collect_token_service_mismatch' };
      }
      if (params.origin && payload.org !== CollectTokenManager.hashOrigin(params.origin)) {
        return { valid: false, reason: 'collect_token_origin_mismatch' };
      }
      if (payload.uah !== CollectTokenManager.hashUserAgent(params.userAgent)) {
        return { valid: false, reason: 'collect_token_ua_mismatch' };
      }
      return { valid: true };
    } catch {
      return { valid: false, reason: 'collect_token_parse_error' };
    }
  }
}
