import crypto from 'node:crypto';
import type { JsonWebKey as NodeJsonWebKey } from 'node:crypto';

export interface JwkSet {
  keys: Array<NodeJsonWebKey & { kid?: string; alg?: string; use?: string }>;
}

export interface ValidatedJwtClaims {
  iss: string;
  sub: string;
  aud: string | string[];
  exp: number;
  nbf?: number;
  iat?: number;
  sid?: string;
  nonce?: string;
  realm?: string;
  amr?: string | string[];
  scope?: string;
  email?: string;
  client_id?: string;
  azp?: string;
}

export function generateRandomBase64Url(bytes = 32): string {
  return crypto.randomBytes(bytes).toString('base64url');
}

export function computeS256Challenge(codeVerifier: string): string {
  return crypto.createHash('sha256').update(codeVerifier, 'ascii').digest('base64url');
}

export function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value, 'utf8').digest('hex');
}

export function constantTimeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function sanitizeReturnTo(raw: string | undefined | null, fallback = '/admin'): string {
  if (!raw) return fallback;
  const trimmed = raw.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//') || trimmed.includes('\\')) {
    return fallback;
  }
  if (/[\r\n\0]/.test(trimmed)) {
    return fallback;
  }
  try {
    const parsed = new URL(trimmed, 'https://console.yesode.com');
    if (parsed.origin !== 'https://console.yesode.com') return fallback;
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return fallback;
  }
}

export async function verifySignedJwt(
  jwt: string,
  jwks: JwkSet,
  expectedIssuer: string,
  expectedAudience: string,
  options: {
    expectedNonce?: string;
    requireAdminPasskey?: boolean;
    allowedAlgs?: ReadonlySet<string>;
    clockSkewSeconds?: number;
  } = {}
): Promise<ValidatedJwtClaims> {
  const parts = jwt.split('.');
  if (parts.length !== 3) {
    throw new Error('Malformed JWT.');
  }

  const [headerB64, payloadB64, sigB64] = parts;
  const header = JSON.parse(Buffer.from(headerB64, 'base64url').toString('utf8')) as {
    alg?: string;
    kid?: string;
    typ?: string;
  };
  const allowedAlgs = options.allowedAlgs ?? new Set(['ES256', 'RS256']);
  if (!header.alg || !allowedAlgs.has(header.alg)) {
    throw new Error(`Disallowed JWT algorithm '${header.alg ?? 'none'}'.`);
  }

  const keyEntry = header.kid
    ? jwks.keys.find((k) => k.kid === header.kid)
    : jwks.keys[0];
  if (!keyEntry) {
    throw new Error('No matching JWK found for token.');
  }

  const publicKey = crypto.createPublicKey({ key: keyEntry, format: 'jwk' });
  const signingInput = Buffer.from(`${headerB64}.${payloadB64}`, 'ascii');
  const signature = Buffer.from(sigB64, 'base64url');

  const verified =
    header.alg === 'ES256'
      ? crypto.verify('sha256', signingInput, { key: publicKey, dsaEncoding: 'ieee-p1363' }, signature)
      : crypto.verify('RSA-SHA256', signingInput, publicKey, signature);

  if (!verified) {
    throw new Error('Invalid JWT signature.');
  }

  const claims = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as ValidatedJwtClaims;
  const normExpectedIss = expectedIssuer.replace(/\/+$/, '');
  const normActualIss = String(claims.iss || '').replace(/\/+$/, '');
  if (normActualIss !== normExpectedIss) {
    throw new Error('JWT issuer mismatch.');
  }

  const audList = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
  if (!audList.includes(expectedAudience)) {
    throw new Error('JWT audience mismatch.');
  }

  const nowSec = Math.floor(Date.now() / 1000);
  const skew = options.clockSkewSeconds ?? 30;
  if (typeof claims.exp !== 'number' || claims.exp + skew <= nowSec) {
    throw new Error('JWT expired.');
  }
  if (typeof claims.nbf === 'number' && claims.nbf - skew > nowSec) {
    throw new Error('JWT not yet valid.');
  }

  if (options.expectedNonce) {
    if (!claims.nonce || !constantTimeEqual(claims.nonce, options.expectedNonce)) {
      throw new Error('ID token nonce mismatch.');
    }
  }

  if (options.requireAdminPasskey) {
    if (String(claims.realm || '').toLowerCase() !== 'admin') {
      throw new Error('Admin realm claim required.');
    }
    const amrValues = Array.isArray(claims.amr)
      ? claims.amr
      : typeof claims.amr === 'string'
        ? [claims.amr]
        : [];
    if (!amrValues.includes('hwk')) {
      throw new Error('Phishing-resistant Passkey (amr=hwk) required.');
    }
  }

  return claims;
}
