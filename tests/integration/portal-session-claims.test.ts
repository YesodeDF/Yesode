import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createHmac } from 'node:crypto';
import { verifyPortalAccessJwt, parseCookieHeader } from '../../apps/portal/src/security/PortalAuthGuard.ts';

const secret = 'test-only-secret-not-for-production';
const now = Math.floor(Date.now() / 1000);
const claims = { sub: 1, cid: 2, role: 'client_owner', sv: 0, iss: 'yesode-portal', aud: 'portal.yesode.com', iat: now, exp: now + 300 };

function token(payload: Record<string, unknown>, algorithm = 'HS256'): string {
  const header = Buffer.from(JSON.stringify({ alg: algorithm, typ: 'JWT' })).toString('base64url');
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const signature = createHmac('sha256', secret).update(header + '.' + body).digest('base64url');
  return header + '.' + body + '.' + signature;
}

test('portal rejects signed tokens with invalid claims or algorithm', () => {
  assert.ok(verifyPortalAccessJwt(token(claims), secret));
  for (const changes of [{ exp: undefined }, { exp: '9999999999' }, { exp: now - 1 }, { exp: now + 86400 }, { role: 'admin' }, { aud: 'console.yesode.com' }, { sub: 0 }]) {
    assert.equal(verifyPortalAccessJwt(token({ ...claims, ...changes }), secret), null);
  }
  assert.equal(verifyPortalAccessJwt(token(claims, 'none'), secret), null);
});

test('malformed unrelated cookies do not crash session parsing', () => {
  const cookies = parseCookieHeader('bad=%ZZ; good=abc; __proto__=x');
  assert.equal(cookies.good, 'abc');
  assert.equal(cookies.bad, undefined);
  assert.equal(Object.getPrototypeOf(cookies), null);
});
