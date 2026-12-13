import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { SearchAccess } from '../../packages/shared/src/search-access/SearchAccess.ts';
import { handleSeoApiRequest } from '../../apps/console/src/seo/infrastructure/http/seoApiHandler.ts';
import { resetSeoSchemaCacheForTests } from '../../apps/console/src/seo/infrastructure/db/SeoSchemaBootstrap.ts';
import type { InternalSqlRunner } from '../../apps/console/src/internal-os/InternalOsDb.ts';

function createPgliteRunner(db: PGlite): InternalSqlRunner {
  return {
    async query(sql: string, params: unknown[] = []) {
      const result = await db.query(sql, params);
      return result.rows as Record<string, unknown>[];
    },
  };
}

function createMockRes() {
  const state = { statusCode: 200, body: null as unknown };
  const res = {
    setHeader() {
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
    end() {
      return res;
    },
  } as unknown as VercelResponse;
  return { res, state };
}

async function setupDb() {
  const db = new PGlite();
  for (const dir of ['apps/console/database/migrations', 'apps/console/database/internal-os']) {
    for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.sql')).sort()) {
      await db.exec(fs.readFileSync(path.join(dir, f), 'utf8'));
    }
  }
  for (const f of [
    '301_seo_intelligence_mvp.sql',
    '302_seo_mvp_hardening.sql',
    '303_search_access_and_verification_vocab.sql',
    '304_search_entitlements_and_requests.sql',
  ]) {
    await db.exec(fs.readFileSync(path.join('apps/console/database/search-intelligence', f), 'utf8'));
  }
  return db;
}

test('SearchAccess entitlements, atomic quota enforcement, and tenant-isolated recommendations', async () => {
  const db = await setupDb();
  resetSeoSchemaCacheForTests();
  const sql = createPgliteRunner(db);

  await db.exec(`
    INSERT INTO public.observatory_admin_users (id, username, email, password_hash, is_active) VALUES
      (1, 'admin', 'admin@yesode.com', 'h', TRUE);
    INSERT INTO internal_os.user_roles (admin_user_id, role_slug) VALUES (1, 'admin');
    INSERT INTO internal_os.companies (id, name) VALUES (10, 'Alpha'), (20, 'Beta');
    INSERT INTO seo_intelligence.seo_properties (id, name, base_url, verification_status, default_access_policy)
    VALUES
      (101, 'Alpha Site 1', 'https://a1.example.com', 'verified_dns', 'public'),
      (102, 'Alpha Site 2', 'https://a2.example.com', 'verified_meta', 'public'),
      (201, 'Beta Site 1', 'https://b1.example.com', 'verified_owner', 'public');
    INSERT INTO client_portal.search_access (company_id, enabled) VALUES (10, TRUE), (20, TRUE);
    INSERT INTO client_portal.search_property_grants (property_id, company_id, granted_at) VALUES
      (101, 10, NOW() - INTERVAL '1 hour'),
      (102, 10, NOW() - INTERVAL '1 hour'),
      (201, 20, NOW() - INTERVAL '1 hour');
  `);

  // Admin sets Alpha entitlement to monthlyAuditLimit = 1
  const setEnt = createMockRes();
  await handleSeoApiRequest(
    {
      method: 'POST',
      query: { action: 'customer-access' },
      body: {
        companyId: 10,
        operation: 'set-entitlement',
        planTier: 'starter',
        maxProjects: 2,
        monthlyAuditLimit: 1,
        maxPagesPerAudit: 250,
      },
      headers: {},
    } as unknown as VercelRequest,
    setEnt.res,
    sql,
    { id: 1, email: 'admin@yesode.com' },
  );
  assert.equal(setEnt.state.statusCode, 200);

  const search = new SearchAccess(sql);

  // Beta cannot request audit on Alpha property
  const crossReq = await search.requestAudit(20, 101, 999);
  assert.deepEqual(crossReq, { ok: false, reason: 'not_eligible' });

  // Concurrent requests on Alpha (limit = 1): at most 1 succeeds
  const [req1, req2] = await Promise.all([
    search.requestAudit(10, 101, 501),
    search.requestAudit(10, 102, 501),
  ]);
  const okCount = [req1, req2].filter((r) => r.ok).length;
  assert.equal(okCount, 1);

  const entAfter = await search.getEntitlement(10);
  assert.equal(entAfter.auditsUsedCurrentPeriod, 1);

  // Duplicate active request on same property does not consume extra quota
  const activeProp = req1.ok ? 101 : 102;
  const dup = await search.requestAudit(10, activeProp, 501);
  assert.equal(dup.ok, false);

  // Recommendations isolation: Beta run 2001 invisible to Alpha
  await db.exec(`
    INSERT INTO seo_intelligence.seo_crawl_runs (id, property_id, mode, status, pages_crawled, pages_failed, created_at, finished_at)
    VALUES
      (1001, 101, 'http_only', 'completed', 10, 0, NOW() - INTERVAL '10 minutes', NOW() - INTERVAL '9 minutes'),
      (2001, 201, 'http_only', 'completed', 5, 0, NOW() - INTERVAL '10 minutes', NOW() - INTERVAL '9 minutes');
    INSERT INTO seo_intelligence.seo_issues (code, category, dimension, classification, default_severity, title, why_it_matters, remediation_guide)
    VALUES ('MISSING_CANONICAL', 'indexation', 'crawlability', 'warning', 'medium', 'Missing canonical', 'why', 'Add canonical tag');
    INSERT INTO seo_intelligence.seo_recommendations (property_id, crawl_run_id, issue_code, title, architectural_root_cause, proposed_fix, priority_score, impact, effort, affected_urls_count)
    VALUES
      (101, 1001, 'MISSING_CANONICAL', 'Missing canonical', 'template', 'Add canonical tag', 80, 'medium', 'S', 3),
      (201, 2001, 'MISSING_CANONICAL', 'Missing canonical', 'template', 'Add canonical tag', 90, 'high', 'S', 5);
  `);

  const recsA = await search.listRecommendations(10, 1001);
  assert.equal(recsA.length, 1);
  assert.equal(recsA[0].remediation_guide, 'Add canonical tag');
  assert.deepEqual(await search.listRecommendations(10, 2001), []);

  await db.close();
});
