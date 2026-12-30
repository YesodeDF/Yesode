// Same-origin OIDC BFF and static asset server for Yesode Mail (mail.yesode.com).
// Zero external dependencies (Node 22 built-ins only). Tokens stay strictly server-side.
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIST_DIR = path.resolve(__dirname, '../dist');
const PORT = Number(process.env.MAIL_BFF_PORT || '8080');
const BIND_HOST = process.env.MAIL_BFF_BIND_HOST || '0.0.0.0';
const PUBLIC_ORIGIN = (process.env.MAIL_PUBLIC_ORIGIN || 'https://mail.yesode.com').replace(/\/$/, '');
const IDENTITY_ISSUER = (process.env.MAIL_IDENTITY_ISSUER || '').replace(/\/$/, '');
const CLIENT_ID = process.env.MAIL_OIDC_CLIENT_ID || 'yesode-mail-bff';
const CLIENT_SECRET = readSecret('MAIL_OIDC_CLIENT_SECRET');
const MESSAGING_API_URL = (process.env.MAIL_MESSAGING_API_URL || '').replace(/\/$/, '');
const MAILBOX_ID = process.env.MAIL_SHARED_MAILBOX_ID || '';
const SCOPES = 'openid profile email offline_access mail.read mail.send mail.manage';

const TX_COOKIE = '__Host-yesode_mail_tx';
const SESSION_COOKIE = '__Host-yesode_mail_session';
const CSRF_HEADER = 'x-csrf-token';
const MAX_BODY_BYTES = 1024 * 1024;
const SESSION_TTL_MS = 8 * 60 * 60 * 1000;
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
    out[part.slice(0, idx).trim()] = decodeURIComponent(part.slice(idx + 1).trim());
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

function decodeJwtPayload(jwt) {
  const parts = jwt.split('.');
  if (parts.length !== 3) return null;
  try {
    return JSON.parse(Buffer.from(parts[1].replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8'));
  } catch {
    return null;
  }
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
  if (!sess || sess.expiresAt < Date.now()) {
    sessions.delete(sid);
    return null;
  }
  return { sid, sess };
}

function requireCsrf(req, sess) {
  const provided = String(req.headers[CSRF_HEADER] || '');
  const expected = sess.csrfToken;
  if (!provided || provided.length !== expected.length) return false;
  return crypto.timingSafeEqual(Buffer.from(provided), Buffer.from(expected));
}

function serveStatic(req, res, pathname) {
  const safePath = pathname === '/' ? '/index.html' : pathname;
  const full = path.resolve(DIST_DIR, `.${safePath}`);
  if (!full.startsWith(DIST_DIR)) {
    sendJson(res, 403, { error: 'forbidden' });
    return;
  }
  const target = fs.existsSync(full) && fs.statSync(full).isFile()
    ? full
    : path.join(DIST_DIR, 'index.html');
  if (!fs.existsSync(target)) {
    sendJson(res, 503, { error: 'frontend_not_built' });
    return;
  }
  const ext = path.extname(target).toLowerCase();
  const mime = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'application/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.svg': 'image/svg+xml',
    '.png': 'image/png',
    '.json': 'application/json',
  }[ext] || 'application/octet-stream';
  const data = fs.readFileSync(target);
  res.writeHead(200, {
    'Content-Type': mime,
    'Content-Length': data.length,
    'Content-Security-Policy': "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'",
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
    'Cache-Control': ext === '.html' ? 'no-store' : 'public, max-age=3600',
  });
  res.end(data);
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url || '/', PUBLIC_ORIGIN);
    const p = url.pathname;

    if (p === '/health/live' && (req.method === 'GET' || req.method === 'HEAD')) {
      sendJson(res, 200, { status: 'alive', service: 'yesode-mail-bff' });
      return;
    }

    if (p === '/api/auth/login' && req.method === 'GET') {
      if (!IDENTITY_ISSUER || !CLIENT_SECRET) {
        sendJson(res, 503, { error: 'oidc_not_configured' });
        return;
      }
      const state = b64url(crypto.randomBytes(24));
      const nonce = b64url(crypto.randomBytes(24));
      const verifier = b64url(crypto.randomBytes(32));
      const challenge = b64url(crypto.createHash('sha256').update(verifier).digest());
      const txId = b64url(crypto.randomBytes(24));
      transactions.set(txId, { state, nonce, verifier, expiresAt: Date.now() + TX_TTL_MS });
      setCookie(res, TX_COOKIE, txId, 600, true);
      const authUrl = new URL(`${IDENTITY_ISSUER}/connect/authorize`);
      authUrl.searchParams.set('client_id', CLIENT_ID);
      authUrl.searchParams.set('redirect_uri', `${PUBLIC_ORIGIN}/api/auth/callback`);
      authUrl.searchParams.set('response_type', 'code');
      authUrl.searchParams.set('scope', SCOPES);
      authUrl.searchParams.set('state', state);
      authUrl.searchParams.set('nonce', nonce);
      authUrl.searchParams.set('code_challenge', challenge);
      authUrl.searchParams.set('code_challenge_method', 'S256');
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
      const basic = Buffer.from(`${CLIENT_ID}:${CLIENT_SECRET}`).toString('base64');
      const tokenRes = await fetch(`${IDENTITY_ISSUER}/connect/token`, {
        method: 'POST',
        headers: {
          Authorization: `Basic ${basic}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: new URLSearchParams({
          grant_type: 'authorization_code',
          code,
          redirect_uri: `${PUBLIC_ORIGIN}/api/auth/callback`,
          code_verifier: tx.verifier,
        }),
      });
      if (!tokenRes.ok) {
        sendJson(res, 401, { error: 'token_exchange_failed' });
        return;
      }
      const tokens = await tokenRes.json();
      const claims = tokens.id_token ? decodeJwtPayload(tokens.id_token) : null;
      if (!claims || claims.nonce !== tx.nonce) {
        sendJson(res, 401, { error: 'invalid_id_token' });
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
        sendJson(res, 200, { authenticated: false });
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
      }
      setCookie(res, SESSION_COOKIE, '', 0, true);
      sendJson(res, 200, { loggedOut: true });
      return;
    }

    if (p.startsWith('/api/mail/')) {
      const active = getActiveSession(req);
      if (!active) {
        sendJson(res, 401, { error: 'unauthorized' });
        return;
      }
      if (!MESSAGING_API_URL || !MAILBOX_ID) {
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
      const body = isMutation ? await readBody(req) : undefined;
      const upstream = await fetch(upstreamUrl, {
        method: req.method,
        headers: {
          Authorization: `Bearer ${active.sess.accessToken}`,
          'Content-Type': 'application/json',
        },
        body,
      });
      const text = await upstream.text();
      res.writeHead(upstream.status, {
        'Content-Type': upstream.headers.get('content-type') || 'application/json',
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
      });
      res.end(text);
      return;
    }

    serveStatic(req, res, p);
  } catch (err) {
    const code = err?.message === 'payload_too_large' ? 413 : 500;
    sendJson(res, code, { error: code === 413 ? 'payload_too_large' : 'internal_error' });
  }
});

server.listen(PORT, BIND_HOST, () => {
  console.log(`[yesode-mail-bff] listening on ${BIND_HOST}:${PORT}`);
});
