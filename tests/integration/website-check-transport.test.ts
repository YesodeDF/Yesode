import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import type { VercelRequest, VercelResponse } from '@vercel/node';
import {
  inspectWebsite,
  requestPinnedHeaders,
} from '../../apps/labs/src/observatory-demo/infrastructure/PinnedWebsiteInspector.ts';
import handler from '../../apps/labs/src/observatory-demo/infrastructure/http/publicWebsiteCheckHandler.ts';

function createMockRes() {
  const state = { statusCode: 200, headers: {} as Record<string, string>, body: null as unknown };
  const res = {
    setHeader(k: string, v: string) {
      state.headers[k.toLowerCase()] = v;
      return res;
    },
    status(code: number) {
      state.statusCode = code;
      return res;
    },
    json(payload: unknown) {
      state.body = payload;
      return res;
    },
  } as unknown as VercelResponse;
  return { res, state };
}

test('PinnedWebsiteInspector performs real local HTTP HEAD transport, handles redirects, and enforces timeout', async () => {
  const server = http.createServer((req, res) => {
    if (req.url === '/redirect') {
      res.writeHead(301, { Location: '/ok' });
      res.end();
      return;
    }
    if (req.url === '/slow') {
      setTimeout(() => {
        res.writeHead(200);
        res.end();
      }, 300);
      return;
    }
    res.writeHead(200, {
      'strict-transport-security': 'max-age=31536000',
      'x-content-type-options': 'nosniff',
    });
    res.end();
  });

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  assert.ok(addr && typeof addr === 'object');
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  const localValidator = async (raw: string) => {
    const url = new URL(raw);
    return {
      url,
      pinnedIp: '127.0.0.1',
      port: Number(url.port),
      family: 4 as const,
      hostname: url.hostname,
      resolvedIp: '127.0.0.1',
    };
  };

  try {
    const report = await inspectWebsite(`${baseUrl}/redirect`, localValidator, requestPinnedHeaders);
    assert.equal(report.status, 200);
    assert.equal(report.redirectCount, 1);
    assert.equal(report.https, false);
    assert.ok(report.presentHeaders.includes('strict-transport-security'));
    assert.ok(report.presentHeaders.includes('x-content-type-options'));

    // Timeout enforcement via requestPinnedHeaders
    const target = await localValidator(`${baseUrl}/slow`);
    await assert.rejects(
      () => requestPinnedHeaders(target, 50),
      /Inspection deadline exceeded/,
    );
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

test('publicWebsiteCheckHandler enforces flag off (503), fail-closed Redis (503), and concurrent 5/min quota (429)', async () => {
  const prevFlag = process.env.PUBLIC_WEBSITE_CHECK_ENABLED;
  const prevUrl = process.env.UPSTASH_REDIS_REST_URL;
  const prevToken = process.env.UPSTASH_REDIS_REST_TOKEN;

  let counter = 0;
  let failRedis = false;
  const redisServer = http.createServer((req, res) => {
    req.resume();
    req.on('end', () => {
      if (failRedis) {
        res.writeHead(500);
        res.end('redis error');
        return;
      }
      const allowed = counter < 5 ? 1 : 0;
      if (allowed === 1) counter += 1;
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ result: allowed }));
    });
  });

  await new Promise<void>((resolve) => redisServer.listen(0, '127.0.0.1', resolve));
  const redisAddr = redisServer.address();
  assert.ok(redisAddr && typeof redisAddr === 'object');

  try {
    // Flag off -> 503
    delete process.env.PUBLIC_WEBSITE_CHECK_ENABLED;
    {
      const { res, state } = createMockRes();
      await handler(
        { method: 'POST', headers: { 'content-type': 'application/json' }, body: { url: 'https://example.com' }, socket: { remoteAddress: '1.2.3.4' } } as unknown as VercelRequest,
        res,
      );
      assert.equal(state.statusCode, 503);
    }

    // Flag on + Redis failing -> 503 fail closed
    process.env.PUBLIC_WEBSITE_CHECK_ENABLED = '1';
    process.env.UPSTASH_REDIS_REST_URL = `http://127.0.0.1:${redisAddr.port}`;
    process.env.UPSTASH_REDIS_REST_TOKEN = 'test-token';
    failRedis = true;
    {
      const { res, state } = createMockRes();
      await handler(
        { method: 'POST', headers: { 'content-type': 'application/json' }, body: { url: 'https://example.com' }, socket: { remoteAddress: '1.2.3.4' } } as unknown as VercelRequest,
        res,
      );
      assert.equal(state.statusCode, 503);
    }

    // Redis healthy -> 5 allowed, 6th..8th return 429 with Retry-After
    failRedis = false;
    const results = await Promise.all(
      Array.from({ length: 8 }, async () => {
        const { res, state } = createMockRes();
        await handler(
          {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: { url: 'http://127.0.0.1:1/blocked-ssrf' },
            socket: { remoteAddress: '1.2.3.4' },
          } as unknown as VercelRequest,
          res,
        );
        return state;
      }),
    );

    const rateLimited = results.filter((s) => s.statusCode === 429);
    const inspectedOrBlockedSsrf = results.filter((s) => s.statusCode === 422);
    assert.equal(rateLimited.length, 3);
    assert.equal(inspectedOrBlockedSsrf.length, 5);
    assert.equal(rateLimited[0].headers['retry-after'], '60');
  } finally {
    if (prevFlag === undefined) delete process.env.PUBLIC_WEBSITE_CHECK_ENABLED;
    else process.env.PUBLIC_WEBSITE_CHECK_ENABLED = prevFlag;
    if (prevUrl === undefined) delete process.env.UPSTASH_REDIS_REST_URL;
    else process.env.UPSTASH_REDIS_REST_URL = prevUrl;
    if (prevToken === undefined) delete process.env.UPSTASH_REDIS_REST_TOKEN;
    else process.env.UPSTASH_REDIS_REST_TOKEN = prevToken;
    await new Promise<void>((resolve) => redisServer.close(() => resolve()));
  }
});
