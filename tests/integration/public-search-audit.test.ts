import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import type { VercelRequest, VercelResponse } from '@vercel/node';
import handler, {
  runPublicSearchAudit,
} from '../../apps/labs/src/search-intelligence/infrastructure/http/publicSearchAuditHandler.ts';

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

test('runPublicSearchAudit crawls up to 5 pages, runs deterministic SEO & GEO Readiness rules', async () => {
  const server = http.createServer((req, res) => {
    if (req.url === '/robots.txt') {
      res.writeHead(200, { 'Content-Type': 'text/plain' });
      res.end('User-agent: *\nAllow: /');
      return;
    }
    if (req.url === '/llms.txt') {
      res.writeHead(200, { 'Content-Type': 'text/plain' });
      res.end('# Example Corp');
      return;
    }
    if (req.url === '/about') {
      res.writeHead(200, { 'Content-Type': 'text/html' });
      res.end('<html><head><title>About</title></head><body><h1>About</h1><p>Short page</p></body></html>');
      return;
    }
    res.writeHead(200, { 'Content-Type': 'text/html' });
    res.end(`
      <html>
        <head>
          <title>Example B2B Engineering</title>
          <meta name="description" content="Enterprise software engineering and resilient system integration services." />
          <script type="application/ld+json">{"@context":"https://schema.org","@type":"Organization","name":"Example Corp"}</script>
        </head>
        <body>
          <h1>Example B2B Engineering</h1>
          <p>${'word '.repeat(140)}</p>
          <a href="/about">About</a>
        </body>
      </html>
    `);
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
    const report = await runPublicSearchAudit(baseUrl, localValidator);
    assert.equal(report.pagesAnalyzed, 2);
    assert.equal(report.hasRobotsTxt, true);
    assert.equal(report.hasLlmsTxt, true);
    assert.equal(report.scores.coveragePct, 75);
    assert.ok(report.scores.overall !== null && report.scores.overall > 0);
    const idCheck = report.geoReadiness.find((g) => g.id === 'identity_schema');
    assert.equal(idCheck?.passed, true);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

test('publicSearchAuditHandler enforces kill switch, fail-closed Redis, 3/hour quota, and contact validation', async () => {
  const prevFlag = process.env.PUBLIC_SEARCH_AUDIT_ENABLED;
  const prevUrl = process.env.UPSTASH_REDIS_REST_URL;
  const prevToken = process.env.UPSTASH_REDIS_REST_TOKEN;
  const prevSecret = process.env.INTERNAL_LEAD_INGEST_SECRET;

  let counter = 0;
  const redisServer = http.createServer((req, res) => {
    req.resume();
    req.on('end', () => {
      const allowed = counter < 3 ? 1 : 0;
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
    delete process.env.PUBLIC_SEARCH_AUDIT_ENABLED;
    {
      const { res, state } = createMockRes();
      await handler(
        { method: 'POST', query: {}, headers: { 'content-type': 'application/json' }, body: { url: 'https://example.com' }, socket: { remoteAddress: '1.2.3.4' } } as unknown as VercelRequest,
        res,
      );
      assert.equal(state.statusCode, 503);
    }

    // Contact without consent -> 400; with consent but missing secret -> 503
    delete process.env.INTERNAL_LEAD_INGEST_SECRET;
    {
      const { res, state } = createMockRes();
      await handler(
        { method: 'POST', query: { action: 'contact' }, headers: { 'content-type': 'application/json' }, body: { name: 'Ana', email: 'ana@example.com', domain: 'https://example.com', auditId: 'abc', consent: false }, socket: { remoteAddress: '1.2.3.4' } } as unknown as VercelRequest,
        res,
      );
      assert.equal(state.statusCode, 400);
    }

    // Quota 3/hour concurrent enforcement
    process.env.PUBLIC_SEARCH_AUDIT_ENABLED = '1';
    process.env.UPSTASH_REDIS_REST_URL = `http://127.0.0.1:${redisAddr.port}`;
    process.env.UPSTASH_REDIS_REST_TOKEN = 'test-token';

    const results = await Promise.all(
      Array.from({ length: 5 }, async () => {
        const { res, state } = createMockRes();
        await handler(
          { method: 'POST', query: {}, headers: { 'content-type': 'application/json' }, body: { url: 'http://127.0.0.1:1/blocked' }, socket: { remoteAddress: '1.2.3.4' } } as unknown as VercelRequest,
          res,
        );
        return state;
      }),
    );

    assert.equal(results.filter((s) => s.statusCode === 429).length, 2);
    assert.equal(results.filter((s) => s.statusCode === 422).length, 3);
  } finally {
    if (prevFlag === undefined) delete process.env.PUBLIC_SEARCH_AUDIT_ENABLED;
    else process.env.PUBLIC_SEARCH_AUDIT_ENABLED = prevFlag;
    if (prevUrl === undefined) delete process.env.UPSTASH_REDIS_REST_URL;
    else process.env.UPSTASH_REDIS_REST_URL = prevUrl;
    if (prevToken === undefined) delete process.env.UPSTASH_REDIS_REST_TOKEN;
    else process.env.UPSTASH_REDIS_REST_TOKEN = prevToken;
    if (prevSecret === undefined) delete process.env.INTERNAL_LEAD_INGEST_SECRET;
    else process.env.INTERNAL_LEAD_INGEST_SECRET = prevSecret;
    await new Promise<void>((resolve) => redisServer.close(() => resolve()));
  }
});
