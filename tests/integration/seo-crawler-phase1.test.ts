import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { PGlite } from '@electric-sql/pglite';
import {
  SsrfBlockedError,
  compareHtmlVsDom,
  extractHtmlSignals,
  isUrlAllowedByRobots,
  parseRobotsTxt,
  parseSitemapXml,
} from '../../packages/seo-core/src/index.ts';
import {
  InMemorySnapshotStorageAdapter,
  purgeExpiredSnapshots,
} from '../../apps/console/src/seo/infrastructure/storage/SnapshotStorageAdapters.ts';
import {
  ensureSeoSchema,
  resetSeoSchemaCacheForTests,
} from '../../apps/console/src/seo/infrastructure/db/SeoSchemaBootstrap.ts';
import { SeoRepository } from '../../apps/console/src/seo/infrastructure/db/SeoPropertyRepository.ts';
import { fetchWithSsrfAndRedirects } from '../../apps/console/worker/seo/HttpFetcher.ts';
import { CrawlWorker } from '../../apps/console/worker/seo/CrawlWorker.ts';
import {
  PlaywrightRenderer,
  assertEgressProxyConfigured,
} from '../../apps/console/worker/seo/PlaywrightRenderer.ts';
import type { InternalSqlRunner, SqlRow } from '../../apps/console/src/internal-os/InternalOsDb.ts';

function createPgliteRunner(db: PGlite): InternalSqlRunner {
  return {
    async query(sqlText: string, params: unknown[] = []): Promise<SqlRow[]> {
      const res = await db.query(sqlText, params);
      return (res.rows || []) as SqlRow[];
    },
  };
}

test('Phase 1 Extractors: RobotsTxtParser, SitemapParser, HtmlExtractor (<main> hash), and HtmlVsDomComparator', () => {
  const robots = parseRobotsTxt(`
User-agent: *
Disallow: /admin/
Allow: /admin/public
Crawl-delay: 1
Sitemap: https://yesode.com/sitemap.xml
`);
  assert.equal(robots.sitemaps[0], 'https://yesode.com/sitemap.xml');
  assert.equal(isUrlAllowedByRobots('/admin/secret', robots), false);
  assert.equal(isUrlAllowedByRobots('/admin/public', robots), true);

  const sm = parseSitemapXml(`<urlset><url><loc>https://yesode.com/pt</loc></url></urlset>`);
  assert.equal(sm.kind, 'urlset');
  assert.deepEqual(sm.urls, ['https://yesode.com/pt']);

  const page1 = extractHtmlSignals(
    `<html><head><title>Page 1</title><link rel="canonical" href="https://yesode.com/pt" /><script type="application/ld+json">{bad json</script></head><body><header>Same Header Nav</header><main><h1>First</h1><p>Unique alpha content</p><a href="/pt/next">Next</a><a href="https://github.com/YesodeDF">GH</a></main><footer>Same Footer</footer></body></html>`,
    'https://yesode.com/pt',
  );
  const page2 = extractHtmlSignals(
    `<html><head><title>Page 2</title></head><body><header>Same Header Nav</header><main><h1>Second</h1><p>Unique beta content</p></main><footer>Same Footer</footer></body></html>`,
    'https://yesode.com/en',
  );

  assert.equal(page1.title, 'Page 1');
  assert.equal(page1.canonicalUrl, 'https://yesode.com/pt');
  assert.equal(page1.jsonLdBlocks[0].valid, false);
  assert.notEqual(page1.mainContentHash, page2.mainContentHash);
  assert.deepEqual(page1.internalLinks, ['https://yesode.com/pt/next']);
  assert.deepEqual(page1.externalLinks, ['https://github.com/YesodeDF']);

  const emptySpa = extractHtmlSignals(`<html><body><div id="root"></div></body></html>`, 'https://yesode.com/spa');
  const hydrated = extractHtmlSignals(
    `<html><head><title>SPA</title></head><body><main><h1>Loaded</h1><p>${'word '.repeat(30)}</p></main></body></html>`,
    'https://yesode.com/spa',
  );
  const diff = compareHtmlVsDom(emptySpa, hydrated);
  assert.equal(diff.criticalJsDependency, true);
  assert.ok(diff.diffScore > 0.3);
});

test('Phase 1 HttpFetcher & CrawlWorker: crawls sitemap/links, detects redirect loops, orphans, and blocks SSRF redirects', async () => {
  const server = http.createServer((req, res) => {
    const urlPath = req.url || '/';
    if (urlPath === '/robots.txt') {
      res.writeHead(200, { 'Content-Type': 'text/plain' });
      res.end(`User-agent: *\nSitemap: http://127.0.0.1:${port}/sitemap.xml\n`);
      return;
    }
    if (urlPath === '/sitemap.xml') {
      res.writeHead(200, { 'Content-Type': 'application/xml' });
      res.end(
        `<urlset>
          <url><loc>http://127.0.0.1:${port}/pt</loc></url>
          <url><loc>http://127.0.0.1:${port}/orphan</loc></url>
        </urlset>`,
      );
      return;
    }
    if (urlPath === '/pt') {
      res.writeHead(200, { 'Content-Type': 'text/html' });
      res.end(
        `<html><head><title>Home PT</title><meta name="description" content="Desc PT"></head>
         <body><main><h1>Home</h1><p>Welcome to Yesode PT</p><a href="/pt/about">About</a><a href="/broken">Broken</a></main></body></html>`,
      );
      return;
    }
    if (urlPath === '/pt/about') {
      res.writeHead(200, { 'Content-Type': 'text/html' });
      res.end(`<html><head><title>About</title></head><body><main><h1>About</h1><p>About body</p></main></body></html>`);
      return;
    }
    if (urlPath === '/orphan') {
      res.writeHead(200, { 'Content-Type': 'text/html' });
      res.end(`<html><head><title>Orphan</title></head><body><main><h1>Orphan</h1><p>No inlinks</p></main></body></html>`);
      return;
    }
    if (urlPath === '/loop-a') {
      res.writeHead(301, { Location: `/loop-b` });
      res.end();
      return;
    }
    if (urlPath === '/loop-b') {
      res.writeHead(301, { Location: `/loop-a` });
      res.end();
      return;
    }
    if (urlPath === '/ssrf-redirect') {
      res.writeHead(302, { Location: 'http://169.254.169.254/latest/meta-data/' });
      res.end();
      return;
    }
    res.writeHead(404, { 'Content-Type': 'text/html' });
    res.end('<html><body>Not Found</body></html>');
  });

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = (server.address() as { port: number }).port;

  try {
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

    // Redirect loop detection
    const loopRes = await fetchWithSsrfAndRedirects(`http://127.0.0.1:${port}/loop-a`, {
      validateTarget: localTestValidate,
    });
    assert.equal(loopRes.redirectLoop, true);

    // SSRF guard blocks redirect target 169.254.169.254 even when initial hop was allowed
    let hop = 0;
    await assert.rejects(
      () =>
        fetchWithSsrfAndRedirects(`http://127.0.0.1:${port}/ssrf-redirect`, {
          validateTarget: async (rawUrl) => {
            hop++;
            if (hop === 1) return localTestValidate(rawUrl);
            const { validateAndPinUrlTarget } = await import('../../packages/seo-core/src/index.ts');
            return validateAndPinUrlTarget(rawUrl);
          },
        }),
      SsrfBlockedError,
    );

    const db = new PGlite();
    const sql = createPgliteRunner(db);
    resetSeoSchemaCacheForTests();
    await ensureSeoSchema(sql);

    const propRows = await sql.query(
      `INSERT INTO seo_intelligence.seo_properties (name, base_url)
       VALUES ('Local Test', $1) RETURNING id`,
      [`http://127.0.0.1:${port}`],
    );
    const propId = Number(propRows[0].id);

    const repo = new SeoRepository(sql);
    const runId = await repo.enqueueCrawlRun({
      propertyId: propId,
      seedUrls: [`http://127.0.0.1:${port}/pt`],
    });

    const storage = new InMemorySnapshotStorageAdapter();
    const worker = new CrawlWorker(sql, storage, {
      requestDelayMs: 0,
      fetcherOptions: { validateTarget: localTestValidate },
    });
    const report = await worker.executeRun(runId);

    assert.equal(report.status, 'completed');
    assert.equal(report.soft404Detected, false);
    assert.ok(report.pagesCrawled >= 4); // /pt, /orphan, /pt/about, /broken

    const pages = await sql.query(
      `SELECT normalized_url, is_orphan FROM seo_intelligence.seo_pages WHERE property_id = $1`,
      [propId],
    );
    const orphanRow = pages.find((p) => String(p.normalized_url).endsWith('/orphan'));
    const aboutRow = pages.find((p) => String(p.normalized_url).endsWith('/pt/about'));
    assert.equal(Boolean(orphanRow?.is_orphan), true);
    assert.equal(Boolean(aboutRow?.is_orphan), false);

    // Persisted robots, sitemap, page_links, and BROKEN_INTERNAL_LINK rule
    const robotsSnaps = await sql.query(
      `SELECT id FROM seo_intelligence.seo_robots_snapshots WHERE crawl_run_id = $1`,
      [runId],
    );
    const sitemapEntries = await sql.query(
      `SELECT loc_url FROM seo_intelligence.seo_sitemap_entries WHERE crawl_run_id = $1`,
      [runId],
    );
    const pageLinks = await sql.query(
      `SELECT target_url, target_http_status FROM seo_intelligence.seo_page_links WHERE crawl_run_id = $1`,
      [runId],
    );
    const brokenOccs = await sql.query(
      `SELECT issue_code FROM seo_intelligence.seo_issue_occurrences WHERE crawl_run_id = $1 AND issue_code = 'BROKEN_INTERNAL_LINK'`,
      [runId],
    );
    assert.ok(robotsSnaps.length >= 1);
    assert.ok(sitemapEntries.length >= 2);
    assert.ok(
      pageLinks.some(
        (l) => String(l.target_url).endsWith('/broken') && Number(l.target_http_status) === 404,
      ),
    );
    assert.ok(brokenOccs.length >= 1);

    await db.close();
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

test('Phase 1 Hardening: Playwright fail-closed without proxy, sub-resource SSRF check, retry -> paused, and snapshot retention purge', async () => {
  const prevProxy = process.env.SEO_EGRESS_PROXY_URL;
  delete process.env.SEO_EGRESS_PROXY_URL;
  try {
    assert.throws(() => assertEgressProxyConfigured(), /SEO_EGRESS_PROXY_URL/);
    const renderer = new PlaywrightRenderer({
      dnsResolver: async () => [{ address: '10.0.0.1', family: 4 }],
    });
    await assert.rejects(() => renderer.init(), /SEO_EGRESS_PROXY_URL/);
    await assert.rejects(
      () => renderer.validateSubresourceUrl('https://subresource.example.com/app.js'),
      SsrfBlockedError,
    );
  } finally {
    if (prevProxy !== undefined) process.env.SEO_EGRESS_PROXY_URL = prevProxy;
  }

  // Server dropping connection on / to trigger network error -> retry -> paused (never premature completed)
  const server = http.createServer((req, res) => {
    if (req.url === '/robots.txt') {
      res.writeHead(200, { 'Content-Type': 'text/plain' });
      res.end('User-agent: *\nAllow: /\n');
      return;
    }
    req.socket.destroy();
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = (server.address() as { port: number }).port;

  const db = new PGlite();
  const sql = createPgliteRunner(db);
  resetSeoSchemaCacheForTests();
  await ensureSeoSchema(sql);

  try {
    const propRows = await sql.query(
      `INSERT INTO seo_intelligence.seo_properties (name, base_url)
       VALUES ('Retry Test', $1) RETURNING id`,
      [`http://127.0.0.1:${port}`],
    );
    const propId = Number(propRows[0].id);
    const repo = new SeoRepository(sql);
    const runId = await repo.enqueueCrawlRun({
      propertyId: propId,
      seedUrls: [`http://127.0.0.1:${port}/`],
    });

    const storage = new InMemorySnapshotStorageAdapter();
    const worker = new CrawlWorker(sql, storage, {
      requestDelayMs: 0,
      retryWaitBudgetMs: 50,
      fetcherOptions: {
        validateTarget: async (rawUrl) => {
          const u = new URL(rawUrl);
          return {
            url: u,
            hostname: u.hostname,
            port: Number(u.port) || 80,
            pinnedIp: '127.0.0.1',
            ipFamily: 4 as const,
          };
        },
      },
    });
    const report = await worker.executeRun(runId);
    assert.equal(report.status, 'paused');

    // Snapshot purge clears raw_snapshot_uri for expired rows
    const pRows = await sql.query(
      `INSERT INTO seo_intelligence.seo_pages (property_id, normalized_url)
       VALUES ($1, $2) RETURNING id`,
      [propId, `http://127.0.0.1:${port}/old`],
    );
    const stored = await storage.putSnapshot(propId, runId, {
      url: `http://127.0.0.1:${port}/old`,
      finalUrl: `http://127.0.0.1:${port}/old`,
      httpStatus: 200,
      headers: {},
      rawHtml: '<html></html>',
      collectedAt: '2020-01-01T00:00:00.000Z',
    });
    await sql.query(
      `INSERT INTO seo_intelligence.seo_page_snapshots
         (crawl_run_id, page_id, http_status, final_url, raw_snapshot_uri, collected_at)
       VALUES ($1, $2, 200, $3, $4, '2020-01-01T00:00:00.000Z')`,
      [runId, Number(pRows[0].id), `http://127.0.0.1:${port}/old`, stored.uri],
    );
    const purged = await purgeExpiredSnapshots(sql, storage, propId, 30);
    assert.equal(purged.deletedCount, 1);
    assert.equal(purged.failedCount, 0);
    const afterPurge = await sql.query(
      `SELECT raw_snapshot_uri FROM seo_intelligence.seo_page_snapshots WHERE crawl_run_id = $1`,
      [runId],
    );
    assert.equal(afterPurge[0].raw_snapshot_uri, null);
  } finally {
    await db.close();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});
