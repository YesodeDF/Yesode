// Same-origin OIDC BFF for Yesode Mail (mail.yesode.com).
// Zero external dependencies (Node 22 built-ins only). Tokens stay strictly server-side.
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import { oidcUrl, verifyIdentityToken } from './oidc.mjs';
import { allowsRequest } from './routes.mjs';
const PORT = Number(process.env.MAIL_BFF_PORT || '8080');
const BIND_HOST = process.env.MAIL_BFF_BIND_HOST || '0.0.0.0';
const PUBLIC_ORIGIN = (process.env.MAIL_PUBLIC_ORIGIN || 'https://mail.yesode.com').replace(/\/$/, '');
const IDENTITY_ISSUER = (process.env.MAIL_IDENTITY_ISSUER || '').replace(/\/$/, '');
const CLIENT_ID = 'yesode-mail-bff';
const BRIDGE_SECRET = readSecret('MAIL_BRIDGE_SECRET');
const CLIENT_SECRET = readSecret('MAIL_OIDC_CLIENT_SECRET');
const MESSAGING_API_URL = (process.env.MAIL_MESSAGING_API_URL || '').replace(/\/$/, '');
const MAILBOX_ID = process.env.MAIL_SHARED_MAILBOX_ID || '';
const CONSOLE_LEAD_INGEST_URL = (process.env.CONSOLE_LEAD_INGEST_URL || '').trim();
const CONSOLE_LEAD_INGEST_SECRET = readSecret('INTERNAL_LEAD_INGEST_SECRET');
const ACCESS_REQUEST_SINK_URL = (process.env.MAIL_ACCESS_REQUEST_SINK_URL || '').trim();
const SCOPES = 'openid profile email offline_access mail.read mail.send mail.manage';
const accessRequestHits = [];

const TX_COOKIE = '__Host-yesode_mail_tx';
const SESSION_COOKIE = '__Host-yesode_mail_session';
const CSRF_HEADER = 'x-csrf-token';
const MAX_BODY_BYTES = 1024 * 1024;
const SESSION_TTL_MS = 8 * 60 * 60 * 1000;
const IDLE_TTL_MS = 30 * 60 * 1000;
const OIDC_TIMEOUT_MS = 7000;
const TX_TTL_MS = 10 * 60 * 1000;

const transactions = new Map();
const sessions = new Map();

function readSecret(name) {
  const filePath = process.env[`${name}_FILE`];
  if (filePath && fs.existsSync(filePath)) return fs.readFileSync(filePath, 'utf8').trim();
  return (process.env[name] || '').trim();
}

function b64url(buf) {
  return buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function parseCookies(req) {
  const out = Object.create(null);
  const raw = req.headers.cookie || '';
  for (const part of raw.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const name = part.slice(0, idx).trim();
    const value = part.slice(idx + 1).trim();
    if (/^[A-Za-z0-9_-]+$/.test(value) && !(name in out)) out[name] = value;
    else out[name] = '';
  }
  return out;
}

function setCookie(res, name, value, maxAgeSec, httpOnly = true) {
  const parts = [
    `${name}=${encodeURIComponent(value)}`,
    'Path=/',
    'Secure',
    'SameSite=Lax',
    `Max-Age=${maxAgeSec}`,
  ];
  if (httpOnly) parts.push('HttpOnly');
  const prev = res.getHeader('Set-Cookie');
  const list = Array.isArray(prev) ? prev : prev ? [String(prev)] : [];
  list.push(parts.join('; '));
  res.setHeader('Set-Cookie', list);
}

function sendJson(res, status, data) {
  const raw = Buffer.from(JSON.stringify(data));
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': raw.length,
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
  });
  res.end(raw);
}

let discovery;
async function configuration() {
  if (discovery && discovery.until > Date.now()) return discovery.value;
  const response = await secureFetch(oidcUrl(IDENTITY_ISSUER + '/.well-known/openid-configuration', IDENTITY_ISSUER));
  if (!response.ok) throw new Error('issuer unavailable');
  const document = await response.json();
  if (![IDENTITY_ISSUER, IDENTITY_ISSUER + '/'].includes(document.issuer)) throw new Error('issuer mismatch');
  const value = Object.fromEntries(['authorization_endpoint','token_endpoint','jwks_uri','revocation_endpoint']
    .map(name => [name, oidcUrl(document[name], IDENTITY_ISSUER)]));
  value.issuer = document.issuer;
  discovery = { value, until: Date.now() + 300000 };
  return value;
}

function secureFetch(url, options = {}) {
  return fetch(url, {...options, redirect:'error', signal:AbortSignal.timeout(OIDC_TIMEOUT_MS)});
}

async function tokenRequest(values) {
  const cfg = await configuration();
  return secureFetch(cfg.token_endpoint, {
    method: 'POST',
    body: new URLSearchParams({...values, client_id:CLIENT_ID, client_secret:CLIENT_SECRET}),
  });
}

async function identityClaims(token, expected) {
  const cfg = await configuration();
  const result = await secureFetch(cfg.jwks_uri);
  if (!result.ok) throw new Error('JWKS unavailable');
  return verifyIdentityToken(token, await result.json(), cfg.issuer, CLIENT_ID, expected);
}

function accessExpiry(tokens) {
  if (typeof tokens.access_token !== 'string' || !tokens.access_token ||
      String(tokens.token_type).toLowerCase() !== 'bearer' ||
      !Number.isFinite(tokens.expires_in) || tokens.expires_in <= 0) throw new Error('invalid token response');
  return Date.now() + tokens.expires_in * 1000;
}

async function refresh(active) {
  const { sid, sess } = active;
  if (sess.accessExpiresAt > Date.now() + 20000) return true;
  if (!sess.refreshToken) { sessions.delete(sid); return false; }
  if (sess.refreshing) return sess.refreshing;
  sess.refreshing = (async () => {
    try {
      const response = await tokenRequest({grant_type:'refresh_token', refresh_token:sess.refreshToken});
      if (!response.ok) {
        const problem = await response.json().catch(() => null);
        if (response.status === 400 && problem?.error === 'invalid_grant') {
          sessions.delete(sid);
          return false;
        }
        throw new MailUpstreamUnavailable();
      }
      const tokens = await response.json();
      const expires = accessExpiry(tokens);
      if (tokens.id_token) await identityClaims(tokens.id_token, {nonce:sess.nonce, subject:sess.subject});
      if (sessions.get(sid) !== sess || sess.expiresAt <= Date.now()) {
        await Promise.all([revoke(tokens.access_token, 'access_token'), revoke(tokens.refresh_token, 'refresh_token')]);
        return false;
      }
      sess.accessToken = tokens.access_token;
      sess.refreshToken = tokens.refresh_token ?? sess.refreshToken;
      sess.accessExpiresAt = expires;
      return true;
    } catch {
      // Keep the local session for a retry. No token is forwarded without a successful refresh.
      throw new MailUpstreamUnavailable();
    } finally {
      sess.refreshing = null;
    }
  })();
  return sess.refreshing;
}

async function revoke(token, hint) {
  if (!token) return true;
  try {
    const cfg = await configuration();
    const response = await secureFetch(cfg.revocation_endpoint, { method: 'POST',
      body: new URLSearchParams({token, token_type_hint:hint, client_id:CLIENT_ID, client_secret:CLIENT_SECRET}),
    });
    return response.ok;
  } catch { return false; }
}

async function readBody(req) {
  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    total += chunk.length;
    if (total > MAX_BODY_BYTES) throw new Error('payload_too_large');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

function getActiveSession(req) {
  const sid = parseCookies(req)[SESSION_COOKIE];
  if (!sid) return null;
  const sess = sessions.get(sid);
  if (!sess || sess.expiresAt <= Date.now() || sess.lastSeen + IDLE_TTL_MS <= Date.now()) {
    sessions.delete(sid);
    return null;
  }
  return { sid, sess };
}

function equalSecret(provided, expected) {
  if (typeof provided !== 'string' || !expected) return false;
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function requireCsrf(req, sess) {
  return req.headers.origin === PUBLIC_ORIGIN && equalSecret(req.headers[CSRF_HEADER], sess.csrfToken);
}

class MailUpstreamUnavailable extends Error {}

async function checkGateway(response) {
  if (response.status >= 500) throw new MailUpstreamUnavailable();
  if (response.status !== 401) return;
  const problem = await response.clone().json().catch(() => null);
  if (['exchange_unavailable_fail_closed', 'phantom_exchange_unconfigured', 'invalid_exchange_payload', 'mtls_required'].includes(problem?.error) ||
      /^exchange_rejected_(429|5\d\d)$/.test(problem?.error ?? '')) {
    throw new MailUpstreamUnavailable();
  }
}

async function verifyMailboxAccess(session) {
  if (!MESSAGING_API_URL.startsWith('https://') || !/^[0-9a-f-]{36}$/i.test(MAILBOX_ID)) throw new MailUpstreamUnavailable();
  const response = await secureFetch(`${MESSAGING_API_URL}/api/v1/mailboxes/${MAILBOX_ID}/messages?limit=1`, {
    headers: {Authorization: `Bearer ${session.accessToken}`},
  });
  try {
    await checkGateway(response);
    if (response.ok) return null;
    if (response.status === 401) return 'expired';
    if ([403, 404].includes(response.status)) return 'forbidden';
    throw new MailUpstreamUnavailable();
  } finally {
    await response.body?.cancel();
  }
}

setInterval(() => {
  const now = Date.now();
  for (const [id, tx] of transactions) if (tx.expiresAt <= now) transactions.delete(id);
  for (const [id, session] of sessions) {
    if (session.expiresAt <= now || session.lastSeen + IDLE_TTL_MS <= now) sessions.delete(id);
  }
}, 60000).unref();

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url || '/', PUBLIC_ORIGIN);
    const p = url.pathname;
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('CDN-Cache-Control', 'no-store');
    res.setHeader('Vercel-CDN-Cache-Control', 'no-store');

    if (p === '/health/live' && (req.method === 'GET' || req.method === 'HEAD')) {
      sendJson(res, 200, { status: 'alive', service: 'yesode-mail-bff' });
      return;
    }

    if (BRIDGE_SECRET.length < 32 || !equalSecret(req.headers['x-yesode-mail-bridge'], BRIDGE_SECRET)
      || !allowsRequest(p, req.method)) {
      sendJson(res, 404, {error:'not_found'});
      return;
    }
    if (p === '/api/auth/login' && req.method === 'GET') {
      if (!IDENTITY_ISSUER || !CLIENT_SECRET) {
        sendJson(res, 503, { error: 'oidc_not_configured' });
        return;
      }
      if (transactions.size >= 2048) {
        sendJson(res, 503, {error:'login_capacity_exceeded'});
        return;
      }
      const cfg = await configuration();
      const state = b64url(crypto.randomBytes(24));
      const nonce = b64url(crypto.randomBytes(24));
      const verifier = b64url(crypto.randomBytes(32));
      const challenge = b64url(crypto.createHash('sha256').update(verifier).digest());
      const txId = b64url(crypto.randomBytes(24));
      transactions.set(txId, { state, nonce, verifier, expiresAt: Date.now() + TX_TTL_MS });
      setCookie(res, TX_COOKIE, txId, 600, true);
      const authUrl = new URL(cfg.authorization_endpoint);
      authUrl.searchParams.set('client_id', CLIENT_ID);
      authUrl.searchParams.set('redirect_uri', `${PUBLIC_ORIGIN}/api/auth/callback`);
      authUrl.searchParams.set('response_type', 'code');
      authUrl.searchParams.set('scope', SCOPES);
      authUrl.searchParams.set('state', state);
      authUrl.searchParams.set('nonce', nonce);
      authUrl.searchParams.set('code_challenge', challenge);
      authUrl.searchParams.set('code_challenge_method', 'S256');
      if (url.searchParams.get('mode') === 'json') {
        sendJson(res, 200, { authorizationUrl: authUrl.toString() });
        return;
      }
      res.writeHead(302, { Location: authUrl.toString(), 'Cache-Control': 'no-store' });
      res.end();
      return;
    }

    if (p === '/api/auth/callback' && req.method === 'GET') {
      const txId = parseCookies(req)[TX_COOKIE];
      const tx = txId ? transactions.get(txId) : null;
      if (txId) transactions.delete(txId);
      setCookie(res, TX_COOKIE, '', 0, true);
      const code = url.searchParams.get('code') || '';
      const state = url.searchParams.get('state') || '';
      if (!tx || tx.expiresAt < Date.now() || !code || state !== tx.state) {
        sendJson(res, 400, { error: 'invalid_oidc_callback' });
        return;
      }
      const tokenRes = await tokenRequest({
        grant_type: 'authorization_code', code, redirect_uri: `${PUBLIC_ORIGIN}/api/auth/callback`,
        code_verifier: tx.verifier,
      });
      let tokens, claims, expires;
      try {
        if (!tokenRes.ok) throw new Error('token exchange failed');
        tokens = await tokenRes.json();
        expires = accessExpiry(tokens);
        claims = await identityClaims(tokens.id_token, {nonce:tx.nonce});
        if (!tokens.refresh_token || sessions.size >= 2048) throw new Error('session unavailable');
      } catch {
        sendJson(res, 401, {error:'invalid_oidc_token'});
        return;
      }
      const sid = b64url(crypto.randomBytes(32));
      const csrfToken = b64url(crypto.randomBytes(24));
      sessions.set(sid, {
        accessToken: tokens.access_token,
        refreshToken: tokens.refresh_token || null,
        email: claims.email || '',
        name: claims.name || claims.email || 'Member',
        subject: claims.sub || '',
        csrfToken,
        nonce:tx.nonce,
        accessExpiresAt:expires,
        lastSeen:Date.now(),
        expiresAt: Date.now() + SESSION_TTL_MS,
      });
      setCookie(res, SESSION_COOKIE, sid, SESSION_TTL_MS / 1000, true);
      res.writeHead(302, { Location: '/', 'Cache-Control': 'no-store' });
      res.end();
      return;
    }

    if (p === '/api/auth/session' && req.method === 'GET') {
      const active = getActiveSession(req);
      if (!active) {
        const reason = parseCookies(req)[SESSION_COOKIE] ? 'expired' : undefined;
        setCookie(res, SESSION_COOKIE, '', 0);
        sendJson(res, 200, { authenticated: false, reason });
        return;
      }
      const reason = await refresh(active) ? await verifyMailboxAccess(active.sess) : 'expired';
      if (reason) {
        sessions.delete(active.sid);
        setCookie(res, SESSION_COOKIE, '', 0);
        sendJson(res, 200, { authenticated: false, reason });
        return;
      }
      sendJson(res, 200, {
        authenticated: true,
        email: active.sess.email,
        name: active.sess.name,
        csrfToken: active.sess.csrfToken,
        mailbox: 'social@yesode.com',
      });
      return;
    }

    if (p === '/api/auth/logout' && req.method === 'POST') {
      const active = getActiveSession(req);
      if (active) {
        if (!requireCsrf(req, active.sess)) {
          sendJson(res, 403, { error: 'invalid_csrf' });
          return;
        }
        sessions.delete(active.sid);
        await active.sess.refreshing;
        const checks = await Promise.all([
          revoke(active.sess.accessToken, 'access_token'),
          revoke(active.sess.refreshToken, 'refresh_token'),
        ]);
        if (checks.includes(false)) {
          setCookie(res, SESSION_COOKIE, '', 0);
          sendJson(res, 502, {error:'remote_revocation_failed'});
          return;
        }
      }
      setCookie(res, SESSION_COOKIE, '', 0, true);
      sendJson(res, 200, { loggedOut: true });
      return;
    }

    if (p === '/api/public/access-request' && req.method === 'POST') {
      if (req.headers.origin !== PUBLIC_ORIGIN) {
        sendJson(res, 403, { error: 'invalid_origin' });
        return;
      }
      const now = Date.now();
      while (accessRequestHits.length && accessRequestHits[0] < now - 60000) accessRequestHits.shift();
      if (accessRequestHits.length >= 20) {
        sendJson(res, 429, { error: 'rate_limited' });
        return;
      }
      accessRequestHits.push(now);

      const raw = await readBody(req);
      if (raw.length > 16384) {
        sendJson(res, 413, { error: 'payload_too_large' });
        return;
      }
      let payload;
      try {
        payload = JSON.parse(raw.toString('utf8'));
      } catch {
        sendJson(res, 400, { error: 'invalid_payload' });
        return;
      }
      // Honeypot field silently accepted to avoid tipping off bots.
      if (typeof payload?.website === 'string' && payload.website.trim().length > 0) {
        sendJson(res, 202, { ok: true, status: 'received' });
        return;
      }
      const name = typeof payload?.name === 'string' ? payload.name.trim() : '';
      const email = typeof payload?.email === 'string' ? payload.email.trim().toLowerCase() : '';
      const companyName = typeof payload?.companyName === 'string' ? payload.companyName.trim().slice(0, 160) : '';
      const message = typeof payload?.message === 'string' ? payload.message.trim().slice(0, 2000) : '';
      if (
        name.length < 2 || name.length > 140 ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 180
      ) {
        sendJson(res, 400, { error: 'invalid_fields' });
        return;
      }

      const idempotencyKey = `mail-access:${crypto.createHash('sha256').update(`${email}:${Math.floor(now / 3600000)}`).digest('hex')}`;
      const leadBody = {
        idempotencyKey,
        name,
        email,
        companyName: companyName || undefined,
        message: message || 'Solicitação de acesso ao Yesode Mail.',
        source: 'yesode-mail',
        landingPage: PUBLIC_ORIGIN,
      };

      if (CONSOLE_LEAD_INGEST_URL.startsWith('https://') && CONSOLE_LEAD_INGEST_SECRET) {
        const ingestRes = await secureFetch(CONSOLE_LEAD_INGEST_URL, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-lead-ingest-secret': CONSOLE_LEAD_INGEST_SECRET,
          },
          body: JSON.stringify(leadBody),
        });
        await ingestRes.body?.cancel();
        if (!ingestRes.ok) {
          sendJson(res, 502, { error: 'access_request_failed' });
          return;
        }
        sendJson(res, 202, { ok: true, status: 'received' });
        return;
      }

      if (/^http:\/\/127\.0\.0\.1:\d+\/emails$/.test(ACCESS_REQUEST_SINK_URL)) {
        const sinkRes = await fetch(ACCESS_REQUEST_SINK_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Idempotency-Key': idempotencyKey },
          body: JSON.stringify({
            from: 'Yesode Mail <no-reply@yesode.com>',
            to: ['console@yesode.com'],
            subject: `[Yesode Mail] Solicitação de acesso: ${name}`,
            text: `Nome: ${name}\nE-mail: ${email}\nOrganização: ${companyName || '-'}\nMensagem: ${leadBody.message}\nOrigem: ${PUBLIC_ORIGIN}`,
          }),
          signal: AbortSignal.timeout(5000),
        });
        await sinkRes.body?.cancel();
        if (!sinkRes.ok) {
          sendJson(res, 502, { error: 'access_request_failed' });
          return;
        }
        sendJson(res, 202, { ok: true, status: 'received' });
        return;
      }

      sendJson(res, 503, { error: 'access_request_not_configured' });
      return;
    }

    if (p.startsWith('/api/mail/')) {
      const active = getActiveSession(req);
      if (!active) {
        sendJson(res, 401, { error: 'unauthorized' });
        return;
      }
      if (!MESSAGING_API_URL.startsWith('https://') || !/^[0-9a-f-]{36}$/i.test(MAILBOX_ID)) {
        sendJson(res, 503, { error: 'mail_backend_not_configured' });
        return;
      }
      const isMutation = req.method !== 'GET' && req.method !== 'HEAD';
      if (isMutation && !requireCsrf(req, active.sess)) {
        sendJson(res, 403, { error: 'invalid_csrf' });
        return;
      }
      // Strictly scope upstream path to the server-configured MAILBOX_ID (never trust browser mailbox IDs).
      const relPath = p.slice('/api/mail'.length);
      const upstreamUrl = `${MESSAGING_API_URL}/api/v1/mailboxes/${encodeURIComponent(MAILBOX_ID)}${relPath}${url.search}`;
      if (!await refresh(active)) {
        setCookie(res, SESSION_COOKIE, '', 0);
        sendJson(res, 401, {error:'session_expired'});
        return;
      }
      const body = isMutation ? await readBody(req) : undefined;
      const upstream = await fetch(upstreamUrl, {
        method: req.method,
        headers: {
          Authorization: `Bearer ${active.sess.accessToken}`,
          'Content-Type': 'application/json',
        },
        body, redirect:'error', signal:AbortSignal.timeout(16000),
      });
      await checkGateway(upstream);
      if (upstream.status === 401) {
        sessions.delete(active.sid);
        setCookie(res, SESSION_COOKIE, '', 0);
      } else if (upstream.ok) {
        active.sess.lastSeen = Date.now();
      }
      const text = await upstream.text();
      res.writeHead(upstream.status, {
        'Content-Type': upstream.headers.get('content-type') || 'application/json',
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
        ...(upstream.headers.has('retry-after') ? { 'Retry-After': upstream.headers.get('retry-after') } : {}),
      });
      res.end(text);
      return;
    }

    sendJson(res, 404, {error:'not_found'});
  } catch (err) {
    const code = err?.message === 'payload_too_large' ? 413 : 503;
    sendJson(res, code, { error: code === 413 ? 'payload_too_large' : 'temporarily_unavailable' });
  }
});

server.listen(PORT, BIND_HOST, () => {
  console.log(`[yesode-mail-bff] listening on ${BIND_HOST}:${PORT}`);
});
