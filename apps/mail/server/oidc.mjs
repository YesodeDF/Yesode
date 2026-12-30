import { createPublicKey, verify } from 'node:crypto';

const algorithms = new Map([
  ['RS256', { type: 'RSA', digest: 'RSA-SHA256' }],
  ['ES256', { type: 'EC', digest: 'sha256', curve: 'P-256' }],
]);

function decode(segment) {
  return JSON.parse(Buffer.from(segment, 'base64url').toString('utf8'));
}

export function verifyIdentityToken(token, jwks, issuer, client, { nonce, subject, now = Date.now() / 1000 }) {
  if (typeof token !== 'string' || token.length > 16384) throw new Error('invalid token');
  const parts = token.split('.');
  if (parts.length !== 3 || parts.some(part => !/^[A-Za-z0-9_-]+$/.test(part))) throw new Error('invalid token');
  const [header, body, signature] = parts;
  const { alg, kid, crit } = decode(header);
  const policy = algorithms.get(alg);
  if (!policy || typeof kid !== 'string' || !kid || crit !== undefined) throw new Error('invalid token header');
  const keys = jwks.keys.filter(key => key.kid === kid);
  const [key] = keys;
  if (keys.length !== 1 || key.kty !== policy.type || (key.use && key.use !== 'sig') ||
      (key.alg && key.alg !== alg) || (policy.curve && key.crv !== policy.curve) ||
      (key.key_ops && !key.key_ops.includes('verify'))) throw new Error('invalid signing key');
  const publicKey = createPublicKey({ key, format: 'jwk' });
  if (policy.type === 'RSA' && publicKey.asymmetricKeyDetails.modulusLength < 2048) throw new Error('weak signing key');
  if (!verify(policy.digest, Buffer.from(header + '.' + body), {key:publicKey, dsaEncoding:'ieee-p1363'},
    Buffer.from(signature, 'base64url'))) throw new Error('invalid signature');

  const claims = decode(body);
  const audience = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
  const sub = typeof claims.sub === 'string' && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(claims.sub);
  if (claims.iss !== issuer || !audience.includes(client) || audience.some(value => typeof value !== 'string') ||
      ((audience.length > 1 || claims.azp !== undefined) && claims.azp !== client) ||
      !Number.isSafeInteger(claims.exp) || claims.exp <= now || !Number.isSafeInteger(claims.iat) ||
      claims.iat > now + 30 || (claims.nbf !== undefined && (!Number.isSafeInteger(claims.nbf) || claims.nbf > now)) ||
      !sub || claims.realm !== 'customer' || (subject && claims.sub !== subject) ||
      (!subject && claims.nonce !== nonce) || (subject && claims.nonce !== undefined && claims.nonce !== nonce)) {
    throw new Error('invalid token claims');
  }
  return claims;
}

export function oidcUrl(value, issuer) {
  const url = new URL(value);
  if (url.origin !== new URL(issuer).origin || url.protocol !== 'https:' || url.username ||
      url.password || url.search || url.hash) throw new Error('invalid oidc endpoint');
  return url.href;
}
