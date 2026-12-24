import type { IncomingMessage } from 'node:http';
import { verifySignedJwt, type JwkSet, type ValidatedJwtClaims } from './OidcCryptoVerifier.ts';

let cachedJwks: { expiresAt: number; keys: JwkSet } | null = null;

async function fetchJwks(jwksUrl: string): Promise<JwkSet> {
  const now = Date.now();
  if (cachedJwks && cachedJwks.expiresAt > now) {
    return cachedJwks.keys;
  }
  const resp = await fetch(jwksUrl, { headers: { accept: 'application/json' } });
  if (!resp.ok) {
    throw new Error(`Failed to fetch Identity JWKS (HTTP ${resp.status}).`);
  }
  const keys = (await resp.json()) as JwkSet;
  cachedJwks = { expiresAt: now + 5 * 60 * 1000, keys };
  return keys;
}

export async function verifyGatewayInternalRequest(
  req: IncomingMessage,
  requiredScope: string,
  injectedJwks?: JwkSet
): Promise<ValidatedJwtClaims> {
  const authHeader = String(req.headers.authorization || '');
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!token) {
    throw new Error('Missing Gateway internal Bearer JWT.');
  }

  const issuer = (process.env.IDENTITY_ADMIN_ISSUER || 'https://admin-id.yesode.com').replace(/\/+$/, '');
  const audience = (process.env.CONSOLE_API_AUDIENCE || 'yesode-console-api').trim();
  const jwksUrl = (process.env.IDENTITY_ADMIN_JWKS_URL || `${issuer}/.well-known/jwks.json`).trim();

  const jwks = injectedJwks ?? (await fetchJwks(jwksUrl));
  const claims = await verifySignedJwt(token, jwks, issuer, audience, {
    requireAdminPasskey: true,
    allowedAlgs: new Set(['ES256', 'RS256']),
  });

  const scopes = String(claims.scope || '')
    .split(/\s+/)
    .filter(Boolean);
  if (!scopes.includes(requiredScope)) {
    throw new Error(`Missing required scope '${requiredScope}'.`);
  }

  return claims;
}
