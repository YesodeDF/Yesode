import assert from 'node:assert/strict';
import { test } from 'node:test';
import { inspectWebsite } from '../../apps/labs/src/observatory-demo/infrastructure/PinnedWebsiteInspector.ts';
import { validateAndPinUrlTarget } from '../../packages/seo-core/src/security/SsrfUrlGuard.ts';

const publicResolver = async () => [{ address: '93.184.216.34', family: 4 }];
const validate = (url: string) => validateAndPinUrlTarget(url, publicResolver);

test('website check reports observed headers without inventing uptime', async () => {
  const report = await inspectWebsite('https://example.com/', validate, async (target) => {
    assert.equal(target.pinnedIp, '93.184.216.34');
    return { status: 200, headers: { 'content-security-policy': "default-src 'self'", 'set-cookie': ['secret'] } };
  });
  assert.equal(report.status, 200);
  assert.equal(report.https, true);
  assert.deepEqual(report.presentHeaders, ['content-security-policy']);
  assert.equal(report.redirectCount, 0);
  assert.equal('uptime' in report, false);
  assert.equal(JSON.stringify(report).includes('secret'), false);
});

test('website check revalidates redirect targets before opening a connection', async () => {
  let calls = 0;
  await assert.rejects(inspectWebsite('https://example.com/', validate, async () => {
    calls += 1;
    return { status: 302, headers: { location: 'http://127.0.0.1/' } };
  }), /Blocked URL/);
  assert.equal(calls, 1);
});

test('website check rejects private DNS records and credentials', async () => {
  const mixed = (url: string) => validateAndPinUrlTarget(url, async () => [
    { address: '93.184.216.34', family: 4 }, { address: '10.0.0.1', family: 4 },
  ]);
  const noTransport = async () => { throw new Error('Transport must not run'); };
  await assert.rejects(inspectWebsite('https://example.com', mixed, noTransport), /Blocked URL/);
  await assert.rejects(inspectWebsite('https://user:password@example.com/', validate, noTransport), /credentials/);
  await assert.rejects(inspectWebsite('https://example.com/?secret=1', validate, noTransport), /query parameters/);
});

test('website check bounds redirect loops', async () => {
  await assert.rejects(inspectWebsite('https://example.com/', validate, async () => ({
    status: 302, headers: { location: 'https://example.com/' },
  })), /Redirect loop/);
});
