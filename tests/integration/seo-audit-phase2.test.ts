import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { PGlite } from '@electric-sql/pglite';
import {
  evaluateSeoAuditRules,
  groupOccurrencesIntoRecommendations,
} from '../../packages/seo-core/src/index.ts';
import {
  ensureSeoSchema,
  resetSeoSchemaCacheForTests,
} from '../../apps/console/src/seo/infrastructure/db/SeoSchemaBootstrap.ts';
import { SeoRepository } from '../../apps/console/src/seo/infrastructure/db/SeoPropertyRepository.ts';
import { SeoAuditService } from '../../apps/console/src/seo/audit/SeoAuditService.ts';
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
  const state: { statusCode: number; body: Record<string, unknown>; headers: Record<string, string> } = {
    statusCode: 200,
    body: {},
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
    json(data: Record<string, unknown>) {
      state.body = data;
      return res;
    },
  };
  return { res, state };
}

test('Phase 2 Rule Engine: classifies errors, warnings, and opportunities without inflating heuristics', () => {
  const occurrences = evaluateSeoAuditRules({
    propertyId: 1,
    baseUrl: 'https://yesode.com',
    defaultAccessPolicy: 'public',
    defaultExpectedIndexation: 'indexable',
    routePolicies: [],
    soft404Detected: true,
    snapshots: [
      {
        pageId: 10,
        normalizedUrl: 'https://yesode.com/pt',
        httpStatus: 200,
        finalUrl: 'https://yesode.com/pt',
        redirectChain: [],
        xRobotsTag: null,
        metaRobots: null,
        canonicalUrl: 'https://yesode.com/en',
        title: 'A'.repeat(68),
        metaDescription: null,
        h1List: [],
        hreflangs: [],
        jsonLdBlocks: [],
        htmlWordCount: 120,
        domWordCount: null,
        htmlDomDiffScore: null,
        mainContentHash: 'abc',
        isOrphan: false,
      },
    ],
  });

  const byCode = new Map(occurrences.map((o) => [o.issueCode, o]));
  assert.equal(byCode.get('SOFT_404_ON_INVALID_PATH')?.classification, 'error');
  assert.equal(byCode.get('CANONICAL_MISMATCH')?.classification, 'error');
  assert.equal(byCode.get('MISSING_H1')?.classification, 'warning');
  assert.equal(byCode.get('THIN_CONTENT_SIGNAL')?.classification, 'warning');
  assert.equal(byCode.get('TITLE_TOO_LONG')?.classification, 'opportunity');
  assert.equal(byCode.get('MISSING_DESCRIPTION')?.classification, 'opportunity');

  const recs = groupOccurrencesIntoRecommendations(occurrences);
  assert.ok(recs.length >= 5);
  assert.ok(recs[0].priorityScore >= recs[recs.length - 1].priorityScore);
});

test('Phase 2 Action Center, GitHub Issue, Diff & Strict Full-Coverage Verified Gate (PGlite)', async () => {
  const db = new PGlite();
  const sql = createPgliteRunner(db);
  resetSeoSchemaCacheForTests();
  await ensureSeoSchema(sql);

  await db.exec(`
    CREATE SCHEMA IF NOT EXISTS internal_os;
    CREATE TABLE IF NOT EXISTS internal_os.roles (slug TEXT PRIMARY KEY, name TEXT, description TEXT);
    CREATE TABLE IF NOT EXISTS internal_os.user_roles (admin_user_id INTEGER PRIMARY KEY, role_slug TEXT, assigned_by INTEGER, assigned_at TIMESTAMPTZ DEFAULT NOW());
    CREATE TABLE IF NOT EXISTS internal_os.audit_logs (id BIGSERIAL PRIMARY KEY, actor_user_id INTEGER, actor_email TEXT, entity_type TEXT, entity_id TEXT, action TEXT, summary JSONB, created_at TIMESTAMPTZ DEFAULT NOW());
    INSERT INTO internal_os.user_roles (admin_user_id, role_slug) VALUES (1, 'owner'), (2, 'member') ON CONFLICT DO NOTHING;
  `);

  const repo = new SeoRepository(sql);
  await repo.seedDefaultYesodeProperties();
  const props = await repo.listProperties();
  const siteProp = props.find((p) => p.baseUrl === 'https://yesode.com')!;

  const pageRows = await sql.query(
    `INSERT INTO seo_intelligence.seo_pages (property_id, normalized_url) VALUES ($1, 'https://yesode.com/pt') RETURNING id`,
    [siteProp.id],
  );
  const pageId = Number(pageRows[0].id);

  // Run 1: /pt missing H1
  const run1 = await repo.enqueueCrawlRun({ propertyId: siteProp.id, seedUrls: ['https://yesode.com/pt'] });
  await sql.query(`UPDATE seo_intelligence.seo_crawl_frontier SET status = 'completed' WHERE crawl_run_id = $1`, [run1]);
  await sql.query(
    `INSERT INTO seo_intelligence.seo_page_snapshots
       (crawl_run_id, page_id, http_status, final_url, title, meta_description, canonical_url, h1_list_json, html_word_count, main_content_hash)
     VALUES ($1, $2, 200, 'https://yesode.com/pt', 'Yesode', 'Desc', 'https://yesode.com/pt', '[]'::jsonb, 350, 'hash1')`,
    [run1, pageId],
  );
  await sql.query(`UPDATE seo_intelligence.seo_crawl_runs SET status = 'completed', finished_at = NOW() WHERE id = $1`, [run1]);

  const auditService = new SeoAuditService(sql);
  const eval1 = await auditService.evaluateAndPersistRun(run1, false);
  assert.ok(eval1.occurrencesCount >= 1);

  const occRows = await sql.query(
    `SELECT fingerprint FROM seo_intelligence.seo_issue_occurrences WHERE crawl_run_id = $1 AND issue_code = 'MISSING_H1'`,
    [run1],
  );
  const h1Fp = String(occRows[0].fingerprint);

  // Empty-URL url_backed task must be rejected (400); global task is allowed but never auto-verified
  const emptyTaskRes = createMockRes();
  await handleSeoApiRequest(
    {
      method: 'POST',
      headers: { host: 'console.yesode.com', origin: 'https://console.yesode.com' },
      query: { action: 'tasks' },
      body: {
        propertyId: siteProp.id,
        title: 'Invalid empty URL task',
        fingerprints: [],
        affectedUrls: [],
      },
    } as never,
    emptyTaskRes.res as never,
    sql,
    { id: 1, email: 'owner@yesode.com' },
  );
  assert.equal(emptyTaskRes.state.statusCode, 400);

  const globalTaskRes = createMockRes();
  await handleSeoApiRequest(
    {
      method: 'POST',
      headers: { host: 'console.yesode.com', origin: 'https://console.yesode.com' },
      query: { action: 'tasks' },
      body: {
        propertyId: siteProp.id,
        title: 'Global config task',
        taskScope: 'global',
        fingerprints: [],
        affectedUrls: [],
      },
    } as never,
    globalTaskRes.res as never,
    sql,
    { id: 1, email: 'owner@yesode.com' },
  );
  assert.equal(globalTaskRes.state.statusCode, 201);
  const globalTaskId = Number(globalTaskRes.state.body.id);

  // Create url-backed task & open mocked GitHub Issue
  const createRes = createMockRes();
  await handleSeoApiRequest(
    {
      method: 'POST',
      headers: { host: 'console.yesode.com', origin: 'https://console.yesode.com' },
      query: { action: 'tasks' },
      body: {
        propertyId: siteProp.id,
        title: 'MISSING_H1 on <script>alert(1)</script> /pt',
        fingerprints: [h1Fp],
        affectedUrls: ['https://yesode.com/pt'],
      },
    } as never,
    createRes.res as never,
    sql,
    { id: 1, email: 'owner@yesode.com' },
  );
  assert.equal(createRes.state.statusCode, 201);
  const taskId = Number(createRes.state.body.id);

  // Direct manual transition to verified must be rejected (400)
  const badPatch = createMockRes();
  await handleSeoApiRequest(
    {
      method: 'PATCH',
      headers: { host: 'console.yesode.com', origin: 'https://console.yesode.com' },
      query: { action: 'tasks' },
      body: { id: taskId, status: 'verified' },
    } as never,
    badPatch.res as never,
    sql,
    { id: 1, email: 'owner@yesode.com' },
  );
  assert.equal(badPatch.state.statusCode, 400);

  // Invalid transition triaged -> fixed directly must return 409
  const jumpPatch = createMockRes();
  await handleSeoApiRequest(
    {
      method: 'PATCH',
      headers: { host: 'console.yesode.com', origin: 'https://console.yesode.com' },
      query: { action: 'tasks' },
      body: { id: taskId, status: 'fixed' },
    } as never,
    jumpPatch.res as never,
    sql,
    { id: 1, email: 'owner@yesode.com' },
  );
  assert.equal(jumpPatch.state.statusCode, 409);

  // Valid transition: triaged -> in_progress -> fixed
  const progPatch = createMockRes();
  await handleSeoApiRequest(
    {
      method: 'PATCH',
      headers: { host: 'console.yesode.com', origin: 'https://console.yesode.com' },
      query: { action: 'tasks' },
      body: { id: taskId, status: 'in_progress' },
    } as never,
    progPatch.res as never,
    sql,
    { id: 1, email: 'owner@yesode.com' },
  );
  assert.equal(progPatch.state.statusCode, 200);

  const fixPatch = createMockRes();
  await handleSeoApiRequest(
    {
      method: 'PATCH',
      headers: { host: 'console.yesode.com', origin: 'https://console.yesode.com' },
      query: { action: 'tasks' },
      body: { id: taskId, status: 'fixed' },
    } as never,
    fixPatch.res as never,
    sql,
    { id: 1, email: 'owner@yesode.com' },
  );
  assert.equal(fixPatch.state.statusCode, 200);

  await handleSeoApiRequest(
    {
      method: 'PATCH',
      headers: { host: 'console.yesode.com', origin: 'https://console.yesode.com' },
      query: { action: 'tasks' },
      body: { id: globalTaskId, status: 'in_progress' },
    } as never,
    createMockRes().res as never,
    sql,
    { id: 1, email: 'owner@yesode.com' },
  );
  await handleSeoApiRequest(
    {
      method: 'PATCH',
      headers: { host: 'console.yesode.com', origin: 'https://console.yesode.com' },
      query: { action: 'tasks' },
      body: { id: globalTaskId, status: 'fixed' },
    } as never,
    createMockRes().res as never,
    sql,
    { id: 1, email: 'owner@yesode.com' },
  );

  // Create GitHub Issue via injected port
  const ghRes = createMockRes();
  await handleSeoApiRequest(
    {
      method: 'POST',
      headers: { host: 'console.yesode.com', origin: 'https://console.yesode.com' },
      query: { action: 'task-github-issue' },
      body: { taskId, ownerRepo: 'YesodeDF/Yesode' },
    } as never,
    ghRes.res as never,
    sql,
    { id: 1, email: 'owner@yesode.com' },
    {
      async createIssue() {
        return { issueUrl: 'https://github.com/YesodeDF/Yesode/issues/99', issueNumber: 99 };
      },
    },
  );
  assert.equal(ghRes.state.statusCode, 201);
  assert.equal(ghRes.state.body.issueUrl, 'https://github.com/YesodeDF/Yesode/issues/99');

  // Run 2: /pt FAILS in frontier -> must NOT mark task verified!
  const run2 = await repo.enqueueCrawlRun({ propertyId: siteProp.id, seedUrls: ['https://yesode.com/pt'] });
  await sql.query(`UPDATE seo_intelligence.seo_crawl_frontier SET status = 'failed' WHERE crawl_run_id = $1`, [run2]);
  await sql.query(`UPDATE seo_intelligence.seo_crawl_runs SET status = 'completed', finished_at = NOW() WHERE id = $1`, [run2]);
  const eval2 = await auditService.evaluateAndPersistRun(run2, false);
  assert.equal(eval2.verifiedTasksCount, 0);

  const taskAfterRun2 = await sql.query(`SELECT status, verification_evidence_json FROM seo_intelligence.seo_tasks WHERE id = $1`, [taskId]);
  assert.equal(taskAfterRun2[0].status, 'fixed');
  assert.equal((taskAfterRun2[0].verification_evidence_json as { verificationIncomplete?: boolean }).verificationIncomplete, true);

  // Run 3: /pt completes cleanly WITH H1 -> promotes to verified!
  const run3 = await repo.enqueueCrawlRun({ propertyId: siteProp.id, seedUrls: ['https://yesode.com/pt'] });
  await sql.query(`UPDATE seo_intelligence.seo_crawl_frontier SET status = 'completed' WHERE crawl_run_id = $1`, [run3]);
  await sql.query(
    `INSERT INTO seo_intelligence.seo_page_snapshots
       (crawl_run_id, page_id, http_status, final_url, title, meta_description, canonical_url, h1_list_json, html_word_count, main_content_hash)
     VALUES ($1, $2, 200, 'https://yesode.com/pt', 'Yesode', 'Desc', 'https://yesode.com/pt', '["Yesode Engenharia"]'::jsonb, 350, 'hash1')`,
    [run3, pageId],
  );
  await sql.query(`UPDATE seo_intelligence.seo_crawl_runs SET status = 'completed', finished_at = NOW() WHERE id = $1`, [run3]);
  const eval3 = await auditService.evaluateAndPersistRun(run3, false);
  assert.equal(eval3.verifiedTasksCount, 1);

  const taskAfterRun3 = await sql.query(`SELECT status, verified_run_id FROM seo_intelligence.seo_tasks WHERE id = $1`, [taskId]);
  assert.equal(taskAfterRun3[0].status, 'verified');
  assert.equal(Number(taskAfterRun3[0].verified_run_id), run3);

  // Global task must remain fixed (never auto-verified)
  const globalAfterRun3 = await sql.query(`SELECT status FROM seo_intelligence.seo_tasks WHERE id = $1`, [globalTaskId]);
  assert.equal(globalAfterRun3[0].status, 'fixed');

  // Run 4: MISSING_H1 recurs -> verified task moves to reopened
  const run4 = await repo.enqueueCrawlRun({ propertyId: siteProp.id, seedUrls: ['https://yesode.com/pt'] });
  await sql.query(`UPDATE seo_intelligence.seo_crawl_frontier SET status = 'completed' WHERE crawl_run_id = $1`, [run4]);
  await sql.query(
    `INSERT INTO seo_intelligence.seo_page_snapshots
       (crawl_run_id, page_id, http_status, final_url, title, meta_description, canonical_url, h1_list_json, html_word_count, main_content_hash)
     VALUES ($1, $2, 200, 'https://yesode.com/pt', 'Yesode <img onerror=alert(1)>', 'Desc', 'https://yesode.com/pt', '[]'::jsonb, 350, 'hash1')`,
    [run4, pageId],
  );
  await sql.query(`UPDATE seo_intelligence.seo_crawl_runs SET status = 'completed', finished_at = NOW() WHERE id = $1`, [run4]);
  await auditService.evaluateAndPersistRun(run4, false);
  const taskAfterRun4 = await sql.query(`SELECT status FROM seo_intelligence.seo_tasks WHERE id = $1`, [taskId]);
  assert.equal(taskAfterRun4[0].status, 'reopened');

  // Report export (JSON/CSV/HTML) escapes XSS and isolates recommendations by crawl_run_id
  await sql.query(
    `UPDATE seo_intelligence.seo_properties SET name = 'Yesode <script>alert(1)</script>' WHERE id = $1`,
    [siteProp.id],
  );
  const repRes = createMockRes();
  await handleSeoApiRequest(
    {
      method: 'POST',
      headers: { host: 'console.yesode.com', origin: 'https://console.yesode.com' },
      query: { action: 'reports' },
      body: { propertyId: siteProp.id, crawlRunId: run3, reportType: 'diff' },
    } as never,
    repRes.res as never,
    sql,
    { id: 1, email: 'owner@yesode.com' },
  );
  assert.equal(repRes.state.statusCode, 201);
  assert.ok(String(repRes.state.body.csv).includes('issue_code'));
  const htmlOut = String(repRes.state.body.html);
  assert.ok(htmlOut.includes('Yesode Search Intelligence'));
  assert.equal(htmlOut.includes('<script>alert(1)</script>'), false);
  assert.ok(htmlOut.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));

  const auditRun3 = createMockRes();
  await handleSeoApiRequest(
    {
      method: 'GET',
      headers: { host: 'console.yesode.com', origin: 'https://console.yesode.com' },
      query: { action: 'audit-summary', runId: String(run3) },
      body: {},
    } as never,
    auditRun3.res as never,
    sql,
    { id: 1, email: 'owner@yesode.com' },
  );
  const recsRun3 = (auditRun3.state.body.recommendations || []) as Array<{ crawl_run_id: number }>;
  assert.ok(recsRun3.every((r) => Number(r.crawl_run_id) === run3));

  await db.close();
});

test('Phase 2 Any Site & Quick Audit (runNow): adds external site, blocks JS without egress proxy, runs HTTP audit, and deletes site', async () => {
  const server = http.createServer((req, res) => {
    if (req.url === '/robots.txt') {
      res.writeHead(200, { 'Content-Type': 'text/plain' });
      res.end('User-agent: *\nAllow: /\n');
      return;
    }
    res.writeHead(200, { 'Content-Type': 'text/html' });
    res.end('<html><head><title>External Site</title></head><body><main><h1>Hello External</h1><p>Content here.</p></main></body></html>');
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = (server.address() as { port: number }).port;

  const db = new PGlite();
  const sql = createPgliteRunner(db);
  resetSeoSchemaCacheForTests();
  await ensureSeoSchema(sql);
  await db.exec(`
    CREATE SCHEMA IF NOT EXISTS internal_os;
    CREATE TABLE IF NOT EXISTS internal_os.roles (slug TEXT PRIMARY KEY, name TEXT, description TEXT);
    CREATE TABLE IF NOT EXISTS internal_os.user_roles (admin_user_id INTEGER PRIMARY KEY, role_slug TEXT, assigned_by INTEGER, assigned_at TIMESTAMPTZ DEFAULT NOW());
    CREATE TABLE IF NOT EXISTS internal_os.audit_logs (id BIGSERIAL PRIMARY KEY, actor_user_id INTEGER, actor_email TEXT, entity_type TEXT, entity_id TEXT, action TEXT, summary JSONB, created_at TIMESTAMPTZ DEFAULT NOW());
    INSERT INTO internal_os.user_roles (admin_user_id, role_slug) VALUES (1, 'owner'), (2, 'member') ON CONFLICT DO NOTHING;
  `);

  const localTestValidate = async (rawUrl: string) => {
    const u = new URL(rawUrl);
    return {
      url: u,
      hostname: u.hostname,
      port: Number(u.port) || 80,
      pinnedIp: '127.0.0.1',
      ipFamily: 4 as const,
    };
  };

  try {
    const addRes = createMockRes();
    await handleSeoApiRequest(
      {
        method: 'POST',
        headers: { host: 'console.yesode.com', origin: 'https://console.yesode.com' },
        query: { action: 'properties' },
        body: { name: 'External Test', baseUrl: `http://127.0.0.1:${port}`, groupKey: 'external' },
      } as never,
      addRes.res as never,
      sql,
      { id: 1, email: 'owner@yesode.com' },
      undefined,
      { validateTarget: localTestValidate },
    );
    assert.equal(addRes.state.statusCode, 201);
    assert.equal(addRes.state.body.verificationStatus, 'pending');
    const propId = Number(addRes.state.body.id);

    // Unverified external property crawl must return 403
    const unverifiedCrawl = createMockRes();
    await handleSeoApiRequest(
      {
        method: 'POST',
        headers: { host: 'console.yesode.com', origin: 'https://console.yesode.com' },
        query: { action: 'crawls' },
        body: { propertyId: propId, mode: 'http_only' },
      } as never,
      unverifiedCrawl.res as never,
      sql,
      { id: 1, email: 'owner@yesode.com' },
    );
    assert.equal(unverifiedCrawl.state.statusCode, 403);

    // member cannot owner_override verification (403); owner can (200)
    const memberVerify = createMockRes();
    await handleSeoApiRequest(
      {
        method: 'POST',
        headers: { host: 'console.yesode.com', origin: 'https://console.yesode.com' },
        query: { action: 'property-verify' },
        body: { propertyId: propId, method: 'owner_override' },
      } as never,
      memberVerify.res as never,
      sql,
      { id: 2, email: 'member@yesode.com' },
    );
    assert.equal(memberVerify.state.statusCode, 403);

    const ownerVerify = createMockRes();
    await handleSeoApiRequest(
      {
        method: 'POST',
        headers: { host: 'console.yesode.com', origin: 'https://console.yesode.com' },
        query: { action: 'property-verify' },
        body: { propertyId: propId, method: 'owner_override' },
      } as never,
      ownerVerify.res as never,
      sql,
      { id: 1, email: 'owner@yesode.com' },
    );
    assert.equal(ownerVerify.state.statusCode, 200);

    // Playwright mode without SEO_EGRESS_PROXY_URL must be blocked (400)
    const prevProxy = process.env.SEO_EGRESS_PROXY_URL;
    const prevGhToken = process.env.SEO_GITHUB_TOKEN;
    delete process.env.SEO_EGRESS_PROXY_URL;
    delete process.env.SEO_GITHUB_TOKEN;
    try {
      const jsBlocked = createMockRes();
      await handleSeoApiRequest(
        {
          method: 'POST',
          headers: { host: 'console.yesode.com', origin: 'https://console.yesode.com' },
          query: { action: 'crawls' },
          body: { propertyId: propId, mode: 'http_plus_js' },
        } as never,
        jsBlocked.res as never,
        sql,
        { id: 1, email: 'owner@yesode.com' },
      );
      assert.equal(jsBlocked.state.statusCode, 400);

      // URL Probe inspects 1 URL without queueing multi-page crawl
      const probeRes = createMockRes();
      await handleSeoApiRequest(
        {
          method: 'POST',
          headers: { host: 'console.yesode.com', origin: 'https://console.yesode.com' },
          query: { action: 'url-probe' },
          body: { propertyId: propId, url: `http://127.0.0.1:${port}/` },
        } as never,
        probeRes.res as never,
        sql,
        { id: 1, email: 'owner@yesode.com' },
        undefined,
        { validateTarget: localTestValidate },
      );
      assert.equal(probeRes.state.statusCode, 200);
      assert.equal((probeRes.state.body.probe as { httpStatus: number }).httpStatus, 200);

      // Async crawl enqueue returns 202 and records dispatch_status='failed' when token absent
      const runRes = createMockRes();
      await handleSeoApiRequest(
        {
          method: 'POST',
          headers: { host: 'console.yesode.com', origin: 'https://console.yesode.com' },
          query: { action: 'crawls' },
          body: { propertyId: propId, mode: 'http_only' },
        } as never,
        runRes.res as never,
        sql,
        { id: 1, email: 'owner@yesode.com' },
      );
      assert.equal(runRes.state.statusCode, 202);
      assert.equal(runRes.state.body.executedNow, false);
      assert.equal(runRes.state.body.dispatchStatus, 'failed');
    } finally {
      if (prevProxy !== undefined) process.env.SEO_EGRESS_PROXY_URL = prevProxy;
      if (prevGhToken !== undefined) process.env.SEO_GITHUB_TOKEN = prevGhToken;
    }

    const delRes = createMockRes();
    await handleSeoApiRequest(
      {
        method: 'DELETE',
        headers: { host: 'console.yesode.com', origin: 'https://console.yesode.com' },
        query: { action: 'properties', id: String(propId) },
        body: {},
      } as never,
      delRes.res as never,
      sql,
      { id: 1, email: 'owner@yesode.com' },
    );
    assert.equal(delRes.state.statusCode, 200);
  } finally {
    await db.close();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});
