import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import {
  SsrfBlockedError,
  assertStaticUrlSafe,
  isPublicGlobalIp,
  matchesPathPattern,
  normalizeCrawlUrl,
  resolveRoutePolicy,
  sanitizeSnapshotPayload,
  validateAndPinUrlTarget,
} from '../../packages/seo-core/src/index.ts';
import { IntegrationSecretCipher } from '../../apps/console/src/seo/infrastructure/crypto/IntegrationSecretCipher.ts';
import {
  InMemorySnapshotStorageAdapter,
  resolveSnapshotStorageFromEnv,
} from '../../apps/console/src/seo/infrastructure/storage/SnapshotStorageAdapters.ts';
import {
  ensureSeoSchema,
  resetSeoSchemaCacheForTests,
} from '../../apps/console/src/seo/infrastructure/db/SeoSchemaBootstrap.ts';
import { SeoRepository } from '../../apps/console/src/seo/infrastructure/db/SeoPropertyRepository.ts';
import { handleSeoApiRequest } from '../../apps/console/src/seo/infrastructure/http/seoApiHandler.ts';
import type { InternalSqlRunner, SqlRow } from '../../apps/console/src/internal-os/InternalOsDb.ts';

function createPgliteRunner(db: PGlite): InternalSqlRunner {
  return {
    async query(sqlText: string, params: unknown[] = []): Promise<SqlRow[]> {
      const res = await db.query(sqlText, params);
      return (res.rows || []) as SqlRow[];
    },
  };
}

function createMockRes() {
  const state: { statusCode: number; body: unknown; headers: Record<string, string> } = {
    statusCode: 200,
    body: null,
    headers: {},
  };
  const res = {
    setHeader(k: string, v: string) {
      state.headers[k] = v;
      return res;
    },
    status(code: number) {
      state.statusCode = code;
      return res;
    },
    json(data: unknown) {
      state.body = data;
      return res;
    },
  };
  return { res, state };
}

test('Phase 0 SSRF Guard: blocks private, loopback, metadata, IPv4-mapped IPv6, bad ports/schemes, and private DNS resolutions', async () => {
  assert.equal(isPublicGlobalIp('8.8.8.8'), true);
  assert.equal(isPublicGlobalIp('2606:4700:4700::1111'), true);

  for (const badIp of [
    '127.0.0.1',
    '10.0.0.1',
    '172.16.0.5',
    '192.168.1.10',
    '169.254.169.254',
    '100.64.0.1',
    '224.0.0.1',
    '::1',
    'fc00::1',
    '::ffff:127.0.0.1',
    '::ffff:169.254.169.254',
  ]) {
    assert.equal(isPublicGlobalIp(badIp), false, `Expected ${badIp} to be blocked`);
  }

  for (const badUrl of [
    'file:///etc/passwd',
    'ftp://yesode.com/file',
    'http://user:pass@yesode.com/',
    'https://yesode.com:8443/',
    'http://localhost/admin',
    'http://metadata.google.internal/computeMetadata/v1/',
    'http://service.internal/health',
    'http://169.254.169.254/latest/meta-data/',
    'http://[::ffff:127.0.0.1]/',
  ]) {
    assert.throws(() => assertStaticUrlSafe(badUrl), SsrfBlockedError, `Expected ${badUrl} to throw`);
  }

  await assert.rejects(
    () =>
      validateAndPinUrlTarget('https://rebind.example.com/test', async () => [
        { address: '10.20.30.40', family: 4 },
      ]),
    SsrfBlockedError,
  );

  const pinned = await validateAndPinUrlTarget('https://yesode.com/pt', async () => [
    { address: '76.76.21.21', family: 4 },
  ]);
  assert.equal(pinned.pinnedIp, '76.76.21.21');
  assert.equal(pinned.hostname, 'yesode.com');
  assert.equal(pinned.port, 443);
});

test('Phase 0 SnapshotSanitizer & R2/InMemory Storage: strips cookies/tokens/sensitive query params, gzips, and enforces retention', async () => {
  const clean = sanitizeSnapshotPayload(
    {
      url: 'https://portal.yesode.com/login?token=secret123&next=/pt',
      finalUrl: 'https://portal.yesode.com/login?code=abc&ok=1',
      httpStatus: 200,
      headers: {
        'content-type': 'text/html',
        'set-cookie': 'session=xyz; HttpOnly',
        authorization: 'Bearer secret',
        'x-api-key': '123',
      },
      rawHtml: '<html><body>Hello</body></html>',
      collectedAt: '2026-12-07T00:00:00.000Z',
    },
    1024,
  );

  assert.equal(clean.headers['set-cookie'], undefined);
  assert.equal(clean.headers.authorization, undefined);
  assert.equal(clean.headers['x-api-key'], undefined);
  assert.equal(clean.headers['content-type'], 'text/html');
  assert.ok(clean.url.includes('token=%5BREDACTED%5D'));
  assert.ok(clean.finalUrl.includes('code=%5BREDACTED%5D'));

  const storage = new InMemorySnapshotStorageAdapter();
  const stored = await storage.putSnapshot(1, 10, {
    url: 'https://yesode.com/pt',
    finalUrl: 'https://yesode.com/pt',
    httpStatus: 200,
    headers: { cookie: 'secret=1', 'content-type': 'text/html' },
    rawHtml: '<main>Conteudo</main>',
    collectedAt: '2026-12-01T00:00:00.000Z',
  });
  assert.ok(stored.uri.startsWith('memory://seo/prop_1/run_10/'));
  const loaded = await storage.getSnapshotJson(stored.uri);
  assert.ok(loaded && !loaded.includes('secret=1'));

  const prevNodeEnv = process.env.NODE_ENV;
  const prevAllowMem = process.env.SEO_ALLOW_IN_MEMORY_STORAGE;
  const prevR2 = process.env.R2_ACCOUNT_ID;
  delete process.env.R2_ACCOUNT_ID;
  delete process.env.SEO_ALLOW_IN_MEMORY_STORAGE;
  process.env.NODE_ENV = 'production';
  try {
    assert.throws(() => resolveSnapshotStorageFromEnv(), /R2 credentials/i);
  } finally {
    if (prevNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = prevNodeEnv;
    if (prevAllowMem === undefined) delete process.env.SEO_ALLOW_IN_MEMORY_STORAGE;
    else process.env.SEO_ALLOW_IN_MEMORY_STORAGE = prevAllowMem;
    if (prevR2 !== undefined) process.env.R2_ACCOUNT_ID = prevR2;
  }
  const deleted = await storage.deleteExpiredBefore(1, '2026-12-05T00:00:00.000Z');
  assert.equal(deleted, 1);
  assert.equal(await storage.getSnapshotJson(stored.uri), null);
});

test('Phase 0 RoutePolicyResolver & UrlDiscoveryPolicy: resolves Portal/Site policies and prevents query traps', () => {
  const portalRules = [
    { pathPattern: '/login', priority: 200, accessPolicy: 'public' as const, expectedIndexation: 'noindex' as const },
    { pathPattern: '/projects/*', priority: 150, accessPolicy: 'authenticated' as const, expectedIndexation: 'not_applicable' as const },
  ];

  assert.equal(matchesPathPattern('/projects/123', '/projects/*'), true);
  const loginPolicy = resolveRoutePolicy(
    '/login',
    { accessPolicy: 'authenticated', expectedIndexation: 'not_applicable' },
    portalRules,
  );
  assert.equal(loginPolicy.accessPolicy, 'public');
  assert.equal(loginPolicy.expectedIndexation, 'noindex');

  const projPolicy = resolveRoutePolicy(
    '/projects/42',
    { accessPolicy: 'authenticated', expectedIndexation: 'not_applicable' },
    portalRules,
  );
  assert.equal(projPolicy.accessPolicy, 'authenticated');
  assert.equal(projPolicy.expectedIndexation, 'not_applicable');

  assert.equal(
    normalizeCrawlUrl('https://yesode.com/pt/?utm_source=x&fbclid=1#top', { allowedOrigin: 'https://yesode.com' }),
    'https://yesode.com/pt',
  );
  assert.equal(
    normalizeCrawlUrl('https://yesode.com/assets/app.js', { allowedOrigin: 'https://yesode.com' }),
    null,
  );
});

test('Phase 0 IntegrationSecretCipher: encrypts/decrypts AES-256-GCM and rejects tampered payloads', () => {
  const prev = process.env.SEO_INTEGRATION_SECRET;
  process.env.SEO_INTEGRATION_SECRET = 'test-seo-secret-phase0-only';
  try {
    const encrypted = IntegrationSecretCipher.encrypt('ghp_example_token_123');
    assert.equal(encrypted.includes('ghp_example_token_123'), false);
    assert.equal(IntegrationSecretCipher.decrypt(encrypted), 'ghp_example_token_123');

    const tampered = `${encrypted.slice(0, -2)}AA`;
    assert.throws(() => IntegrationSecretCipher.decrypt(tampered));
  } finally {
    if (prev === undefined) delete process.env.SEO_INTEGRATION_SECRET;
    else process.env.SEO_INTEGRATION_SECRET = prev;
  }
});

test('Phase 0 DB Migration 301, Frontier SKIP LOCKED & Consolidated API RBAC (PGlite)', async () => {
  const db = new PGlite();
  const sql = createPgliteRunner(db);
  resetSeoSchemaCacheForTests();

  // Also test raw SQL files directly first
  const sqlFile301 = fs.readFileSync(
    path.resolve(process.cwd(), 'apps/console/database/search-intelligence/301_seo_intelligence_mvp.sql'),
    'utf8',
  );
  const sqlFile302 = fs.readFileSync(
    path.resolve(process.cwd(), 'apps/console/database/search-intelligence/302_seo_mvp_hardening.sql'),
    'utf8',
  );
  await db.exec(sqlFile301);
  await db.exec(sqlFile302);
  await ensureSeoSchema(sql);

  const repo = new SeoRepository(sql);
  await repo.seedDefaultYesodeProperties();
  const props = await repo.listProperties();
  assert.equal(props.length, 4);

  const runId = await repo.enqueueCrawlRun({
    propertyId: props[0].id,
    seedUrls: ['https://yesode.com/pt', 'https://yesode.com/pt'],
  });
  assert.ok(runId > 0);

  // Active crawl unique index prevents two concurrent runs on the same property
  await assert.rejects(() =>
    repo.enqueueCrawlRun({
      propertyId: props[0].id,
      seedUrls: ['https://yesode.com/en'],
    }),
  );

  // Acquire frontier item via SKIP LOCKED
  const batch1 = await repo.acquireFrontierBatch(runId, 'worker-1', 5, 90);
  assert.equal(batch1.length, 1);
  assert.equal(batch1[0].normalizedUrl, 'https://yesode.com/pt');

  // Second worker gets 0 because row is locked/processing
  const batch2 = await repo.acquireFrontierBatch(runId, 'worker-2', 5, 90);
  assert.equal(batch2.length, 0);

  // Force lease expiration and recover
  await sql.query(
    `UPDATE seo_intelligence.seo_crawl_frontier SET lease_expires_at = NOW() - interval '5 minutes' WHERE id = $1`,
    [batch1[0].id],
  );
  const recovered = await repo.recoverExpiredLeases(runId, 3);
  assert.equal(recovered, 1);

  // Create internal_os roles & viewer user to test RBAC on seoApiHandler
  await db.exec(`
    CREATE SCHEMA IF NOT EXISTS internal_os;
    CREATE TABLE IF NOT EXISTS internal_os.roles (slug TEXT PRIMARY KEY, name TEXT, description TEXT);
    CREATE TABLE IF NOT EXISTS internal_os.user_roles (admin_user_id INTEGER PRIMARY KEY, role_slug TEXT, assigned_by INTEGER, assigned_at TIMESTAMPTZ DEFAULT NOW());
    CREATE TABLE IF NOT EXISTS internal_os.audit_logs (id BIGSERIAL PRIMARY KEY, actor_user_id INTEGER, actor_email TEXT, entity_type TEXT, entity_id TEXT, action TEXT, summary JSONB, created_at TIMESTAMPTZ DEFAULT NOW());
    INSERT INTO internal_os.user_roles (admin_user_id, role_slug) VALUES (1, 'owner'), (2, 'viewer') ON CONFLICT DO NOTHING;
  `);

  const viewerReq = {
    method: 'POST',
    headers: { host: 'console.yesode.com', origin: 'https://console.yesode.com' },
    query: { action: 'crawls' },
    body: { propertyId: props[1].id },
  } as never;
  const viewerRes = createMockRes();
  await handleSeoApiRequest(viewerReq, viewerRes.res as never, sql, { id: 2, email: 'viewer@yesode.com' });
  assert.equal(viewerRes.state.statusCode, 403);

  const ownerReq = {
    method: 'POST',
    headers: { host: 'console.yesode.com', origin: 'https://console.yesode.com' },
    query: { action: 'crawls' },
    body: { propertyId: props[1].id },
  } as never;
  const ownerRes = createMockRes();
  await handleSeoApiRequest(ownerReq, ownerRes.res as never, sql, { id: 1, email: 'owner@yesode.com' });
  assert.equal(ownerRes.state.statusCode, 202);

  await db.close();
});
