import assert from 'node:assert/strict';
import { generateKeyPairSync, sign } from 'node:crypto';
import fs from 'node:fs';
import { test } from 'node:test';
import { verifyIdentityToken, oidcUrl } from '../server/oidc.mjs';
import { allowsRequest } from '../server/routes.mjs';

const issuer = 'https://identity.example.invalid/';
const client = 'yesode-mail-bff';
const subject = 'cdf7bf87-295f-4da5-95fe-8ef2c69c4433';
const nonce = 'random-session-nonce';
const now = 1800000000;
const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
const jwk = { ...publicKey.export({ format: 'jwk' }), use: 'sig', alg: 'ES256', kid: 'fixture' };
const claims = { iss: issuer, aud: client, sub: subject, exp: now + 60, iat: now - 1, nonce, realm: 'customer' };
const b64 = (object) => Buffer.from(JSON.stringify(object)).toString('base64url');

function token(overrides = {}, header = {}) {
  const input = b64({ alg: 'ES256', kid: 'fixture', ...header }) + '.' + b64({ ...claims, ...overrides });
  return input + '.' + sign('sha256', Buffer.from(input), { key: privateKey, dsaEncoding: 'ieee-p1363' }).toString('base64url');
}

function makeRes() {
  const captured = new Map();
  return {
    captured,
    setHeader(k, v) { captured.set(k, v); },
    status(n) { captured.set('status', n); return this; },
    json(body) { captured.set('json', body); return this; },
    end(body) { captured.set('body', body); return this; },
  };
}

test('ID tokens require a matching signature, issuer, audience, time and nonce', () => {
  const jwks = { keys: [jwk] };
  assert.equal(verifyIdentityToken(token(), jwks, issuer, client, { now, nonce }).sub, subject);
  for (const mismatch of [
    { iss: issuer + 'other' }, { aud: 'other' }, { exp: now }, { iat: now + 31 },
    { nonce: 'other' }, { realm: 'admin' }, { aud: [client, 'other'] }, { azp: 'other' },
  ]) {
    assert.throws(() => verifyIdentityToken(token(mismatch), jwks, issuer, client, { now, nonce }));
  }
  for (const header of [{ kid: 'unknown' }, { alg: 'none' }, { crit: ['jku'] }]) {
    assert.throws(() => verifyIdentityToken(token({}, header), jwks, issuer, client, { now, nonce }));
  }
  const jwt = token();
  const [head, body, signature] = jwt.split('.');
  const altered = Buffer.from(signature, 'base64url');
  altered[0] ^= 1;
  assert.throws(() => verifyIdentityToken(head + '.' + body + '.' + altered.toString('base64url'), jwks, issuer, client, { now, nonce }));
  assert.throws(() => verifyIdentityToken(jwt, { keys: [jwk, jwk] }, issuer, client, { now, nonce }));
  assert.throws(() => verifyIdentityToken(jwt, jwks, issuer, client, { now, subject: 'other' }));
});

test('discovery stays at the trusted issuer and routes match exact pairs', () => {
  assert.equal(oidcUrl(issuer + 'jwks', issuer), issuer + 'jwks');
  for (const url of ['http://identity.example.invalid/jwks', 'https://unrelated.invalid/jwks', issuer + 'jwks?a=1']) {
    assert.throws(() => oidcUrl(url, issuer));
  }
  assert.ok(allowsRequest('/api/auth/login', 'GET'));
  assert.ok(allowsRequest('/api/mail/drafts/' + subject, 'DELETE'));
  assert.ok(!allowsRequest('/api/mail/messages/' + subject, 'DELETE'));
  assert.ok(allowsRequest('/api/mail/domain-policies', 'GET'));
  assert.ok(allowsRequest('/api/mail/domain-policies/mail.instagram.com', 'PUT'));
  assert.ok(!allowsRequest('/api/mail/domain-policies/mail.instagram.com', 'DELETE'));
  assert.ok(!allowsRequest('/api/mail/domain-policies/bad..domain', 'PUT'));
  assert.ok(!allowsRequest('/api/mail/../auth/login', 'GET'));
});

test('vercel.json explicitly maps every allowed route to /api/proxy', () => {
  const cfg = JSON.parse(fs.readFileSync(new URL('../vercel.json', import.meta.url), 'utf8'));
  assert.ok(Array.isArray(cfg.rewrites) && cfg.rewrites.length === 13);
  assert.ok(cfg.rewrites.some((rule) => rule.source === '/api/public/access-request'));
  assert.ok(cfg.rewrites.some((rule) => rule.source === '/api/mail/domain-policies'));
  assert.ok(cfg.rewrites.some((rule) => rule.source === '/api/mail/domain-policies/:domain'));
  for (const rule of cfg.rewrites) {
    assert.ok(rule.destination.startsWith('/api/proxy?__yesode_route=/api/'), `Unexpected destination: ${rule.destination}`);
  }
});

test('Vercel single proxy covers login, callback, session, logout, and message routes with strict controls', async (t) => {
  const { default: proxy } = await import('../api/proxy.mjs');
  const originalOrigin = process.env.MAIL_BFF_ORIGIN;
  const originalSecret = process.env.MAIL_BRIDGE_SECRET;
  process.env.MAIL_BFF_ORIGIN = 'https://origin.example.invalid/';
  process.env.MAIL_BRIDGE_SECRET = 'test-bridge-secret-with-32-bytes-minimum';
  t.after(() => {
    if (originalOrigin === undefined) delete process.env.MAIL_BFF_ORIGIN;
    else process.env.MAIL_BFF_ORIGIN = originalOrigin;
    if (originalSecret === undefined) delete process.env.MAIL_BRIDGE_SECRET;
    else process.env.MAIL_BRIDGE_SECRET = originalSecret;
  });

  const seen = [];
  const fetchMock = t.mock.method(globalThis, 'fetch', async (url, options) => {
    seen.push({ url: url.toString(), method: options.method, headers: options.headers, redirect: options.redirect });
    const h = new Headers({ location: '/', 'content-type': 'application/json' });
    h.set('retry-after', '3');
    h.append('set-cookie', '__Host-yesode_mail_tx=; Path=/; Secure; HttpOnly; Max-Age=0');
    h.append('set-cookie', '__Host-yesode_mail_session=fixture; Path=/; Secure; HttpOnly');
    return new Response(JSON.stringify({ ok: true }), { status: 302, headers: h });
  });

  // 1. Login
  let res = makeRes();
  await proxy({ method: 'GET', url: '/api/proxy?__yesode_route=/api/auth/login', headers: { host: 'mail.yesode.com' }, query: { __yesode_route: '/api/auth/login' } }, res);
  assert.equal(res.captured.get('status'), 302);
  assert.equal(seen.at(-1).url, 'https://origin.example.invalid/api/auth/login');

  res = makeRes();
  await proxy({ method: 'GET', url: '/api/proxy?__yesode_route=/api/auth/login&mode=json', headers: { host: 'mail.yesode.com' }, query: { __yesode_route: '/api/auth/login', mode: 'json' } }, res);
  assert.equal(seen.at(-1).url, 'https://origin.example.invalid/api/auth/login?mode=json');
  assert.equal(res.captured.get('Retry-After'), '3');

  // 2. Callback preserving OAuth params, cookies, stripping client authorization
  res = makeRes();
  await proxy({
    method: 'GET',
    url: '/api/proxy?__yesode_route=/api/auth/callback&code=abc&state=xyz',
    headers: { host: 'mail.yesode.com', authorization: 'client-controlled' },
    query: { __yesode_route: '/api/auth/callback', code: 'abc', state: 'xyz' },
  }, res);
  assert.equal(res.captured.get('status'), 302);
  assert.equal(res.captured.get('Vercel-CDN-Cache-Control'), 'no-store');
  assert.equal(res.captured.get('Set-Cookie').length, 2);
  assert.equal(seen.at(-1).url, 'https://origin.example.invalid/api/auth/callback?code=abc&state=xyz');
  assert.equal(seen.at(-1).headers['X-Yesode-Mail-Bridge'], process.env.MAIL_BRIDGE_SECRET);
  assert.equal(seen.at(-1).headers.authorization, undefined);
  assert.equal(seen.at(-1).redirect, 'manual');

  // 3. Session
  res = makeRes();
  await proxy({ method: 'GET', url: '/api/proxy?__yesode_route=/api/auth/session', headers: { host: 'mail.yesode.com', cookie: '__Host-yesode_mail_session=s1' }, query: { __yesode_route: '/api/auth/session' } }, res);
  assert.equal(seen.at(-1).url, 'https://origin.example.invalid/api/auth/session');
  assert.equal(seen.at(-1).headers.cookie, '__Host-yesode_mail_session=s1');

  // 4. Logout preserving CSRF
  res = makeRes();
  await proxy({ method: 'POST', url: '/api/proxy?__yesode_route=/api/auth/logout', headers: { host: 'mail.yesode.com', 'x-csrf-token': 'csrf1' }, query: { __yesode_route: '/api/auth/logout' } }, res);
  assert.equal(seen.at(-1).method, 'POST');
  assert.equal(seen.at(-1).headers['x-csrf-token'], 'csrf1');

  // 5. Messages list & item read/patch & draft delete & send
  res = makeRes();
  await proxy({ method: 'GET', url: '/api/proxy?__yesode_route=/api/mail/messages&folder=inbox&limit=25&before=42', headers: { host: 'mail.yesode.com' }, query: { __yesode_route: '/api/mail/messages', folder: 'inbox', limit: '25', before: '42' } }, res);
  assert.equal(seen.at(-1).url, 'https://origin.example.invalid/api/mail/messages?folder=inbox&limit=25&before=42');

  res = makeRes();
  await proxy({ method: 'PATCH', url: `/api/proxy?__yesode_route=/api/mail/messages/${subject}`, headers: { host: 'mail.yesode.com', 'x-csrf-token': 'csrf1', 'content-type': 'application/json' }, query: { __yesode_route: `/api/mail/messages/${subject}` }, body: { folder: 'archive', read: true } }, res);
  assert.equal(seen.at(-1).method, 'PATCH');
  assert.equal(seen.at(-1).url, `https://origin.example.invalid/api/mail/messages/${subject}`);

  res = makeRes();
  await proxy({ method: 'POST', url: '/api/proxy?__yesode_route=/api/mail/send', headers: { host: 'mail.yesode.com', 'x-csrf-token': 'csrf1', 'content-type': 'application/json' }, query: { __yesode_route: '/api/mail/send' }, body: { to: 'a@example.invalid' } }, res);
  assert.equal(seen.at(-1).url, 'https://origin.example.invalid/api/mail/send');

  const validCalls = fetchMock.mock.callCount();

  // Negative checks: zero upstream fetches allowed.
  // Invalid host
  res = makeRes();
  await proxy({ method: 'GET', headers: { host: 'evil.example.invalid' }, query: { __yesode_route: '/api/auth/session' } }, res);
  assert.equal(res.captured.get('status'), 404);

  // Disallowed method
  res = makeRes();
  await proxy({ method: 'DELETE', headers: { host: 'mail.yesode.com' }, query: { __yesode_route: `/api/mail/messages/${subject}` } }, res);
  assert.equal(res.captured.get('status'), 404);

  // Ambiguous / duplicate routing parameters
  for (const badReq of [
    { method: 'GET', headers: { host: 'mail.yesode.com' }, query: { __yesode_route: ['/api/auth/login', '/api/auth/session'] } },
    { method: 'GET', url: '/api/proxy?__yesode_route=/api/auth/login&__yesode_route=/api/auth/session', headers: { host: 'mail.yesode.com' }, query: { __yesode_route: '/api/auth/login' } },
    { method: 'GET', url: '/api/proxy?__yesode_route=/api/auth/login', headers: { host: 'mail.yesode.com' }, query: { __yesode_route: '/api/auth/session' } },
    { method: 'GET', headers: { host: 'mail.yesode.com' }, query: { __yesode_route: '/api/auth/login', kind: 'auth' } },
    { method: 'GET', headers: { host: 'mail.yesode.com' }, query: { __yesode_route: '/api/mail/../auth/login' } },
    { method: 'GET', headers: { host: 'mail.yesode.com' }, query: { __yesode_route: '/api/mail/messages%2f' } },
  ]) {
    res = makeRes();
    await proxy(badReq, res);
    assert.equal(res.captured.get('status'), 400);
  }

  assert.equal(fetchMock.mock.callCount(), validCalls);
});
