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
