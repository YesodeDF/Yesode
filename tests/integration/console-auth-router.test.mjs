import assert from 'node:assert/strict';
import test from 'node:test';
import handler from '../../apps/console/api/auth/[action].js';

process.env.VERCEL_ENV = 'production';
process.env.ADMIN_ALLOWED_HOSTS = '';
process.env.YESODE_OIDC_ENABLED = 'false';

test('legacy mode remains discoverable', async () => {
  const res = {
    setHeader() {},
    status(code) { this.code = code; return this; },
    json(body) { this.body = body; }
  };
  await handler({ url: '/api/auth/session?action=logout', method: 'GET', headers: { host: 'console.yesode.com' } }, res);
  assert.equal(res.code, 200);
  assert.deepEqual(res.body, { authenticated: false, oidcEnabled: false });
});

for (const [action, method] of Object.entries({
  login: 'GET', callback: 'GET', session: 'GET', me: 'GET', refresh: 'POST', logout: 'POST'
})) {
  test('Console auth routing: ' + action, async () => {
    const res = {
      setHeader(k, v) { this[k] = v; },
      status(code) { this.code = code; return this; },
      json(body) { this.body = body; }
    };
    const url = '/api/auth/' + action + '?action=logout';
    await handler({ url, method: 'DELETE' }, res);
    assert.equal(res.code, 405);
    assert.equal(res.Allow, method);
    await handler({ url, method, headers: { host: 'invalid.invalid' }, query: {} }, res);
    assert.equal(res.code, 403);
    await handler({ url: '/api/auth/unknown?action=login', method }, res);
    assert.equal(res.code, 404);
  });
}
