import assert from 'node:assert/strict';
import { generateKeyPairSync, sign } from 'node:crypto';
import { test } from 'node:test';
import { verifyIdentityToken, oidcUrl } from '../server/oidc.mjs';
import { allowsRequest } from '../server/routes.mjs';

const issuer = 'https://identity.example.invalid/';
const client = 'yesode-mail-bff';
const subject = 'cdf7bf87-295f-4da5-95fe-8ef2c69c4433';
const nonce = 'random-session-nonce';
const now = 1800000000;
const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve:'prime256v1' });
const jwk = {...publicKey.export({format:'jwk'}), use:'sig', alg:'ES256', kid:'fixture'};
const claims = {iss:issuer, aud:client, sub:subject, exp:now+60, iat:now-1, nonce, realm:'customer'};
const b64 = object => Buffer.from(JSON.stringify(object)).toString('base64url');

function token(overrides={}, header={}) {
  const input = b64({alg:'ES256',kid:'fixture',...header}) + '.' + b64({...claims,...overrides});
  return input + '.' + sign('sha256', Buffer.from(input), {key:privateKey,dsaEncoding:'ieee-p1363'}).toString('base64url');
}

test('ID tokens require a matching signature, issuer, audience, time and nonce', () => {
  const jwks = {keys:[jwk]};
  assert.equal(verifyIdentityToken(token(), jwks, issuer, client, {now,nonce}).sub,subject);
  for (const mismatch of [{iss:issuer+'other'}, {aud:'other'}, {exp:now}, {iat:now+31},
    {nonce:'other'}, {realm:'admin'}, {aud:[client,'other']}, {azp:'other'}]) {
    assert.throws(() => verifyIdentityToken(token(mismatch),jwks,issuer,client,{now,nonce}));
  }
  for (const header of [{kid:'unknown'},{alg:'none'},{crit:['jku']}]) {
    assert.throws(() => verifyIdentityToken(token({},header),jwks,issuer,client,{now,nonce}));
  }
  const jwt = token();
  const [head, body, signature] = jwt.split('.');
  const altered = Buffer.from(signature,'base64url');
  altered[0] ^= 1;
  assert.throws(() => verifyIdentityToken(head+'.'+body+'.'+altered.toString('base64url'),jwks,issuer,client,{now,nonce}));
  assert.throws(() => verifyIdentityToken(jwt,{keys:[jwk,jwk]},issuer,client,{now,nonce}));
  assert.throws(() => verifyIdentityToken(jwt,jwks,issuer,client,{now,subject:'other'}));
});

test('discovery stays at the trusted issuer and the bridge matches exact route/method pairs', () => {
  assert.equal(oidcUrl(issuer+'jwks', issuer),issuer+'jwks');
  for (const url of ['http://identity.example.invalid/jwks','https://unrelated.invalid/jwks',issuer+'jwks?a=1']) {
    assert.throws(() => oidcUrl(url,issuer));
  }
  assert.ok(allowsRequest('/api/auth/login','GET'));
  assert.ok(allowsRequest('/api/mail/drafts/'+subject,'DELETE'));
  assert.ok(!allowsRequest('/api/mail/messages/'+subject,'DELETE'));
  assert.ok(!allowsRequest('/api/mail/../auth/login','GET'));
});

test('Vercel bridge keeps cookies and cache controls, and uses only its configured origin', async (t) => {
  const { default: bridge } = await import('../api/oracle/[kind]/[...segments].mjs');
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
  const upstreamHeaders = new Headers({location:'/'});
  upstreamHeaders.append('set-cookie','__Host-yesode_mail_tx=; Path=/; Secure; HttpOnly; Max-Age=0');
  upstreamHeaders.append('set-cookie','__Host-yesode_mail_session=fixture; Path=/; Secure; HttpOnly');
  const fetch = t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url.origin,'https://origin.example.invalid');
    assert.equal(url.pathname,'/api/auth/callback');
    assert.deepEqual([...url.searchParams], [['code','test'],['state','test']]);
    assert.equal(options.redirect,'manual');
    assert.equal(options.headers['X-Yesode-Mail-Bridge'],process.env.MAIL_BRIDGE_SECRET);
    assert.equal(options.headers.authorization,undefined);
    return new Response(null,{status:302,headers:upstreamHeaders});
  });
  const captured = new Map();
  const res = { setHeader: (k,v) => captured.set(k,v), status(n) { captured.set('status',n);return this; }, end() {} };
  const req = {method:'GET',headers:{host:'mail.yesode.com',authorization:'client-controlled'},
    query:{kind:'auth',segments:['callback'],code:'test',state:'test'}};
  await bridge(req,res);
  assert.equal(captured.get('status'),302);
  assert.equal(captured.get('Vercel-CDN-Cache-Control'),'no-store');
  assert.equal(captured.get('Set-Cookie').length,2);
  await bridge({...req,headers:{host:'unknown.example.invalid'}},res);
  assert.equal(captured.get('status'),404);
  assert.equal(fetch.mock.callCount(),1);
});
