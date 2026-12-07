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
import { InMemorySnapshotStorageAdapter } from '../../apps/console/src/seo/infrastructure/storage/SnapshotStorageAdapters.ts';
import {
  ensureSeoSchema,
  resetSeoSchemaCacheForTests,
} from '../../apps/console/src/seo/infrastructure/db/SeoSchemaBootstrap.ts';
import { SeoRepository } from '../../apps/console/src/seo/infrastructure/db/SeoPropertyRepository.ts';
import { fetchWithSsrfAndRedirects } from '../../apps/console/worker/seo/HttpFetcher.ts';
import { CrawlWorker } from '../../apps/console/worker/seo/CrawlWorker.ts';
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

    await db.close();
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});
