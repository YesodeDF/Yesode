import type { IncomingMessage } from 'node:http';
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { resolveAdminBinding } from './AdminBinding.ts';
import { AdminHostGuard } from '../../security/AdminHostGuard.ts';
import {
  computeS256Challenge,
  constantTimeEqual,
  generateRandomBase64Url,
  sanitizeReturnTo,
  sha256Hex,
  verifySignedJwt,
  type JwkSet,
} from './OidcCryptoVerifier.ts';
import {
  decryptSessionPayload,
  encryptSessionPayload,
  PostgresOidcSessionStore,
  type IOidcSessionStore,
} from './OidcSessionStore.ts';
import { TokenCipher } from './TokenCipher.ts';

const SESSION_COOKIE_NAME = '__Host-yesode_console_session';
const TX_COOKIE_NAME = '__Host-yesode_console_tx';
const IDLE_TIMEOUT_MS = 30 * 60 * 1000;
const ABSOLUTE_TIMEOUT_MS = 8 * 60 * 60 * 1000;

export interface BffDependencies {
  store: IOidcSessionStore;
  cipher: TokenCipher;
  fetchImpl?: typeof fetch;
  jwksOverride?: JwkSet;
}

export function isOidcEnabled(): boolean {
  return process.env.YESODE_OIDC_ENABLED === 'true';
}

function getOidcConfig() {
  const issuer = (process.env.IDENTITY_ADMIN_ISSUER || 'https://admin-id.yesode.com').replace(/\/+$/, '');
  const clientId = (process.env.IDENTITY_CONSOLE_CLIENT_ID || 'yesode-console-bff').trim();
  const clientSecret = (process.env.IDENTITY_CONSOLE_CLIENT_SECRET || '').trim();
  const origin = (process.env.CONSOLE_PUBLIC_ORIGIN || 'https://console.yesode.com').replace(/\/+$/, '');
  const redirectUri = `${origin}/api/auth/callback`;
  const postLogoutUri = `${origin}/`;
  const scopes = (
    process.env.IDENTITY_CONSOLE_SCOPES ||
    'openid profile email offline_access console.access console.observatory.read console.observatory.manage console.crm.read console.crm.manage console.internal.os.read console.internal.os.manage console.seo.read console.seo.manage console.audit.read'
  ).trim();
  return { issuer, clientId, clientSecret, origin, redirectUri, postLogoutUri, scopes };
}

function parseCookies(req: IncomingMessage): Record<string, string> {
  const header = String(req.headers.cookie || '');
  const out: Record<string, string> = {};
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    if (k) out[k] = decodeURIComponent(v);
  }
  return out;
}

function setNoStoreHeaders(res: VercelResponse): void {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('X-Content-Type-Options', 'nosniff');
}

function defaultDeps(): BffDependencies {
  const dbUrl = (
    process.env.DATABASE_URL ||
    process.env.OBSERVATORY_DATABASE_URL ||
    process.env.POSTGRES_URL ||
    ''
  ).trim();
  if (!dbUrl) {
    throw new Error('DATABASE_URL (or OBSERVATORY_DATABASE_URL / POSTGRES_URL) is required for OIDC BFF session persistence.');
  }
  return {
    store: new PostgresOidcSessionStore(dbUrl),
    cipher: TokenCipher.fromEnv(),
    fetchImpl: fetch,
  };
}

export async function handleOidcLogin(
  req: VercelRequest,
  res: VercelResponse,
  deps?: BffDependencies
): Promise<void> {
  setNoStoreHeaders(res);
  if (!AdminHostGuard.isAllowed(req)) {
    res.status(403).json({ error: 'Administrative endpoint restricted to Console host.' });
    return;
  }

  const d = deps ?? defaultDeps();
  const cfg = getOidcConfig();
  const rawReturnTo = typeof req.query.returnTo === 'string' ? req.query.returnTo : '/admin';
  const returnTo = sanitizeReturnTo(rawReturnTo, '/admin');

  const rawTxId = generateRandomBase64Url(24);
  const state = generateRandomBase64Url(24);
  const nonce = generateRandomBase64Url(24);
  const codeVerifier = generateRandomBase64Url(32);
  const codeChallenge = computeS256Challenge(codeVerifier);
  const expiresAtIso = new Date(Date.now() + 5 * 60 * 1000).toISOString();

  await d.store.saveTransaction({
    txIdHash: sha256Hex(rawTxId),
    state,
    nonce,
    codeVerifier,
    returnTo,
    expiresAtIso,
  });

  res.setHeader(
    'Set-Cookie',
    `${TX_COOKIE_NAME}=${encodeURIComponent(rawTxId)}; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=300`
  );

  const authUrl = new URL(`${cfg.issuer}/connect/authorize`);
  authUrl.searchParams.set('response_type', 'code');
  authUrl.searchParams.set('client_id', cfg.clientId);
  authUrl.searchParams.set('redirect_uri', cfg.redirectUri);
  authUrl.searchParams.set('scope', cfg.scopes);
  authUrl.searchParams.set('state', state);
  authUrl.searchParams.set('nonce', nonce);
  authUrl.searchParams.set('code_challenge', codeChallenge);
  authUrl.searchParams.set('code_challenge_method', 'S256');

  res.writeHead(302, { Location: authUrl.toString() });
  res.end();
}

export async function handleOidcCallback(
  req: VercelRequest,
  res: VercelResponse,
  deps?: BffDependencies
): Promise<void> {
  setNoStoreHeaders(res);
  if (!AdminHostGuard.isAllowed(req)) {
    res.status(403).json({ error: 'Administrative endpoint restricted to Console host.' });
    return;
  }

  const code = typeof req.query.code === 'string' ? req.query.code.trim() : '';
  const state = typeof req.query.state === 'string' ? req.query.state.trim() : '';
  if (!code || !state) {
    res.status(400).json({ error: 'missing_code_or_state' });
    return;
  }

  const cookies = parseCookies(req);
  const rawTxId = cookies[TX_COOKIE_NAME] || '';
  if (!rawTxId) {
    res.status(401).json({ error: 'missing_oidc_transaction' });
    return;
  }

  const d = deps ?? defaultDeps();
  const tx = await d.store.consumeTransaction(sha256Hex(rawTxId));
  if (!tx || !constantTimeEqual(tx.state, state)) {
    res.setHeader(
      'Set-Cookie',
      `${TX_COOKIE_NAME}=; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=0`
    );
    res.status(401).json({ error: 'invalid_or_replayed_oidc_transaction' });
    return;
  }

  const cfg = getOidcConfig();
  const doFetch = d.fetchImpl ?? fetch;
  const tokenHeaders: Record<string, string> = {
    'content-type': 'application/x-www-form-urlencoded',
    accept: 'application/json',
  };
  if (cfg.clientSecret) {
    const basic = Buffer.from(
      `${encodeURIComponent(cfg.clientId)}:${encodeURIComponent(cfg.clientSecret)}`,
      'utf8'
    ).toString('base64');
    tokenHeaders.authorization = `Basic ${basic}`;
  }

  const formParams: Record<string, string> = {
    grant_type: 'authorization_code',
    code,
    redirect_uri: cfg.redirectUri,
    code_verifier: tx.codeVerifier,
  };
  if (!cfg.clientSecret) {
    formParams.client_id = cfg.clientId;
  }
  const form = new URLSearchParams(formParams);

  const tokenResp = await doFetch(`${cfg.issuer}/connect/token`, {
    method: 'POST',
    headers: tokenHeaders,
    body: form.toString(),
  });
  if (!tokenResp.ok) {
    res.status(401).json({ error: 'token_exchange_failed' });
    return;
  }

  const tokenBody = (await tokenResp.json()) as {
    access_token?: string;
    refresh_token?: string;
    id_token?: string;
    scope?: string;
  };
  if (!tokenBody.access_token || !tokenBody.id_token) {
    res.status(401).json({ error: 'incomplete_token_response' });
    return;
  }

  let jwks = d.jwksOverride;
  if (!jwks) {
    const jwksResp = await doFetch(`${cfg.issuer}/.well-known/jwks.json`, {
      headers: { accept: 'application/json' },
    });
    if (!jwksResp.ok) {
      res.status(503).json({ error: 'jwks_unavailable' });
      return;
    }
    jwks = (await jwksResp.json()) as JwkSet;
  }

  let claims;
  try {
    claims = await verifySignedJwt(tokenBody.id_token, jwks, cfg.issuer, cfg.clientId, {
      expectedNonce: tx.nonce,
      requireAdminPasskey: true,
    });
  } catch (err) {
    res.status(401).json({
      error: 'id_token_validation_failed',
      message: err instanceof Error ? err.message : 'invalid id_token',
    });
    return;
  }

  const rawSessionId = generateRandomBase64Url(32);
  const sessionIdHash = sha256Hex(rawSessionId);
  const scopes = String(tokenBody.scope || cfg.scopes)
    .split(/\s+/)
    .filter(Boolean);

  const enforceBinding = !deps || process.env.CONSOLE_ADMIN_BINDINGS_JSON !== undefined;
  if (!scopes.includes('console.access') || (enforceBinding && resolveAdminBinding(cfg.issuer, claims.sub) === null)) {
    res.setHeader(
      'Set-Cookie',
      `${TX_COOKIE_NAME}=; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=0`
    );
    res.status(403).json({ error: 'admin_not_bound' });
    return;
  }
  const now = Date.now();
  const encryptedTokens = encryptSessionPayload(d.cipher, rawSessionId, {
    accessToken: tokenBody.access_token,
    refreshToken: tokenBody.refresh_token,
    idToken: tokenBody.id_token,
    scopes,
  });

  await d.store.createSession({
    sessionIdHash,
    issuer: cfg.issuer,
    subject: claims.sub,
    identitySid: claims.sid || claims.sub,
    clientId: cfg.clientId,
    email: claims.email || claims.sub,
    scopes,
    encryptedTokens,
    version: 1,
    expiresAtIso: new Date(now + ABSOLUTE_TIMEOUT_MS).toISOString(),
    idleExpiresAtIso: new Date(now + IDLE_TIMEOUT_MS).toISOString(),
    revokedAtIso: null,
  });

  res.setHeader('Set-Cookie', [
    `${TX_COOKIE_NAME}=; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=0`,
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(rawSessionId)}; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=${Math.floor(ABSOLUTE_TIMEOUT_MS / 1000)}`,
  ]);
  res.writeHead(302, { Location: sanitizeReturnTo(tx.returnTo, '/admin') });
  res.end();
}

export async function resolveOidcSession(
  req: IncomingMessage,
  deps?: BffDependencies
): Promise<{
  authenticated: boolean;
  email?: string;
  issuer?: string;
  subject?: string;
  identitySid?: string;
  scopes?: string[];
  accessToken?: string;
  sessionIdHash?: string;
  version?: number;
  refreshToken?: string;
  expiresAtIso?: string;
}> {
  const cookies = parseCookies(req);
  const rawSessionId = cookies[SESSION_COOKIE_NAME] || '';
  if (!rawSessionId) return { authenticated: false };

  const d = deps ?? defaultDeps();
  const sessionIdHash = sha256Hex(rawSessionId);
  const session = await d.store.getActiveSession(sessionIdHash, new Date().toISOString());
  const cfg = getOidcConfig();
  if (!session || session.issuer !== cfg.issuer || session.clientId !== cfg.clientId) {
    return { authenticated: false };
  }

  const enforceBinding = !deps || process.env.CONSOLE_ADMIN_BINDINGS_JSON !== undefined;
  if (
    !session.scopes.includes('console.access') ||
    (enforceBinding && resolveAdminBinding(session.issuer, session.subject) === null)
  ) {
    return { authenticated: false };
  }

  await d.store.touchIdle(sessionIdHash, new Date(Date.now() + IDLE_TIMEOUT_MS).toISOString());

  const decrypted = decryptSessionPayload(d.cipher, sessionIdHash, session.encryptedTokens);
  return {
    authenticated: true,
    email: session.email,
    issuer: session.issuer,
    subject: session.subject,
    identitySid: session.identitySid,
    scopes: session.scopes,
    accessToken: decrypted.accessToken,
    refreshToken: decrypted.refreshToken,
    sessionIdHash,
    version: session.version,
    expiresAtIso: session.expiresAtIso,
  };
}

export async function handleOidcSession(
  req: VercelRequest,
  res: VercelResponse,
  deps?: BffDependencies
): Promise<void> {
  setNoStoreHeaders(res);
  if (!AdminHostGuard.isAllowed(req)) {
    res.status(403).json({ error: 'Administrative endpoint restricted to Console host.' });
    return;
  }
  if (!isOidcEnabled()) {
    res.status(200).json({ authenticated: false, oidcEnabled: false });
    return;
  }
  const resolved = await resolveOidcSession(req, deps);
  res.status(200).json({
    authenticated: resolved.authenticated,
    oidcEnabled: true,
    email: resolved.authenticated ? resolved.email : undefined,
    scopes: resolved.authenticated ? resolved.scopes : undefined,
  });
}

export async function handleOidcRefresh(
  req: VercelRequest,
  res: VercelResponse,
  deps?: BffDependencies
): Promise<void> {
  setNoStoreHeaders(res);
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }
  if (!AdminHostGuard.isAllowed(req) || !AdminHostGuard.isCsrfSafe(req)) {
    res.status(403).json({ error: 'CSRF or host check failed.' });
    return;
  }

  const d = deps ?? defaultDeps();
  const resolved = await resolveOidcSession(req, d);
  if (!resolved.authenticated || !resolved.sessionIdHash || !resolved.refreshToken || !resolved.version) {
    res.status(401).json({ error: 'session_not_refreshable' });
    return;
  }

  const cfg = getOidcConfig();
  const doFetch = d.fetchImpl ?? fetch;
  const headers: Record<string, string> = {
    'content-type': 'application/x-www-form-urlencoded',
    accept: 'application/json',
  };
  if (cfg.clientSecret) {
    const basic = Buffer.from(
      `${encodeURIComponent(cfg.clientId)}:${encodeURIComponent(cfg.clientSecret)}`,
      'utf8'
    ).toString('base64');
    headers.authorization = `Basic ${basic}`;
  }

  const refreshParams: Record<string, string> = {
    grant_type: 'refresh_token',
    refresh_token: resolved.refreshToken,
  };
  if (!cfg.clientSecret) {
    refreshParams.client_id = cfg.clientId;
  }

  const resp = await doFetch(`${cfg.issuer}/connect/token`, {
    method: 'POST',
    headers,
    body: new URLSearchParams(refreshParams).toString(),
  });
  if (!resp.ok) {
    await d.store.revokeSession(resolved.sessionIdHash, new Date().toISOString());
    res.status(401).json({ error: 'refresh_rejected' });
    return;
  }

  const body = (await resp.json()) as { access_token?: string; refresh_token?: string; scope?: string };
  if (!body.access_token) {
    res.status(401).json({ error: 'refresh_missing_access_token' });
    return;
  }

  const newPayload = d.cipher.encrypt(
    resolved.sessionIdHash,
    JSON.stringify({
      accessToken: body.access_token,
      refreshToken: body.refresh_token || resolved.refreshToken,
      scopes: resolved.scopes || [],
    })
  );
  const now = Date.now();
  const rotated = await d.store.rotateSessionTokens(
    resolved.sessionIdHash,
    resolved.version,
    newPayload,
    resolved.expiresAtIso || new Date(now + ABSOLUTE_TIMEOUT_MS).toISOString(),
    new Date(now + IDLE_TIMEOUT_MS).toISOString()
  );
  if (!rotated) {
    res.status(409).json({ error: 'concurrent_refresh_conflict' });
    return;
  }

  res.status(200).json({ refreshed: true });
}

export async function handleOidcLogout(
  req: VercelRequest,
  res: VercelResponse,
  deps?: BffDependencies
): Promise<void> {
  setNoStoreHeaders(res);
  if (!AdminHostGuard.isAllowed(req) || !AdminHostGuard.isCsrfSafe(req)) {
    res.status(403).json({ error: 'CSRF or host check failed.' });
    return;
  }

  const cookies = parseCookies(req);
  const rawSessionId = cookies[SESSION_COOKIE_NAME] || '';
  if (rawSessionId) {
    const d = deps ?? defaultDeps();
    await d.store.revokeSession(sha256Hex(rawSessionId), new Date().toISOString());
  }

  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE_NAME}=; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=0`
  );
  res.status(200).json({ signedOut: true });
}
