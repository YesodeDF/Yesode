import crypto from 'node:crypto';
import {
  compareHtmlVsDom,
  extractHtmlSignals,
  isAllowedHtmlContentType,
  isUrlAllowedByRobots,
  normalizeCrawlUrl,
  parseRobotsTxt,
  parseSitemapXml,
  type ParsedRobotsTxt,
  type UrlDiscoveryConfig,
} from '@yesode/seo-core';
import type { InternalSqlRunner } from '../../src/internal-os/InternalOsDb.ts';
import type { SnapshotStoragePort } from '../../src/seo/domain/ports/SnapshotStoragePort.ts';
import { SeoRepository } from '../../src/seo/infrastructure/db/SeoPropertyRepository.ts';
import { SeoAuditService } from '../../src/seo/audit/SeoAuditService.ts';
import { fetchWithSsrfAndRedirects, type HttpFetcherOptions } from './HttpFetcher.ts';
import type { PlaywrightRenderer } from './PlaywrightRenderer.ts';

export interface CrawlWorkerOptions {
  leaseOwner?: string;
  batchSize?: number;
  requestDelayMs?: number;
  fetcherOptions?: HttpFetcherOptions;
  renderer?: PlaywrightRenderer;
}

export interface CrawlRunReport {
  runId: number;
  status: 'completed' | 'cancelled' | 'failed';
  pagesDiscovered: number;
  pagesCrawled: number;
  pagesFailed: number;
  soft404Detected: boolean;
}

function sleep(ms: number): Promise<void> {
  return ms > 0 ? new Promise((r) => setTimeout(r, ms)) : Promise.resolve();
}

export class CrawlWorker {
  private readonly sql: InternalSqlRunner;
  private readonly storage: SnapshotStoragePort;
  private readonly repo: SeoRepository;
  private readonly leaseOwner: string;
  private readonly batchSize: number;
  private readonly requestDelayMs: number;
  private readonly fetcherOptions: HttpFetcherOptions;
  private readonly renderer?: PlaywrightRenderer;

  constructor(
    sql: InternalSqlRunner,
    storage: SnapshotStoragePort,
    options: CrawlWorkerOptions = {},
  ) {
    this.sql = sql;
    this.storage = storage;
    this.repo = new SeoRepository(sql);
    this.leaseOwner = options.leaseOwner || `worker-${process.pid}`;
    this.batchSize = options.batchSize ?? 5;
    this.requestDelayMs = options.requestDelayMs ?? 250;
    this.fetcherOptions = options.fetcherOptions ?? {};
    this.renderer = options.renderer;
  }

  public async executeRun(runId: number): Promise<CrawlRunReport> {
    const runRows = await this.sql.query(
      `SELECT r.id, r.property_id, r.mode, r.status, r.max_pages, p.base_url, p.crawl_config_json
       FROM seo_intelligence.seo_crawl_runs r
       JOIN seo_intelligence.seo_properties p ON p.id = r.property_id
       WHERE r.id = $1 LIMIT 1`,
      [runId],
    );
    if (!runRows[0]) {
      throw new Error(`Crawl run ${runId} not found.`);
    }

    const row = runRows[0];
    const propertyId = Number(row.property_id);
    const mode = String(row.mode) as 'http_only' | 'http_plus_js';
    const maxPages = Number(row.max_pages) || 250;
    const baseUrl = String(row.base_url);
    const crawlConfig = (row.crawl_config_json as Partial<UrlDiscoveryConfig> & {
      maxDepth?: number;
      respectRobots?: boolean;
    }) || {};
    const maxDepth = crawlConfig.maxDepth ?? 6;
    const respectRobots = crawlConfig.respectRobots ?? true;

    const discoveryConfig: UrlDiscoveryConfig = {
      allowedOrigin: new URL(baseUrl).origin,
      allowPathPatterns: crawlConfig.allowPathPatterns,
      denyPathPatterns: crawlConfig.denyPathPatterns,
      queryParamMode: crawlConfig.queryParamMode ?? 'strip_tracking',
      allowedQueryParams: crawlConfig.allowedQueryParams,
    };

    await this.sql.query(
      `UPDATE seo_intelligence.seo_crawl_runs
       SET status = 'running', started_at = COALESCE(started_at, NOW())
       WHERE id = $1 AND status = 'queued'`,
      [runId],
    );

    let parsedRobots: ParsedRobotsTxt = { groups: [], sitemaps: [] };
    try {
      const robotsRes = await fetchWithSsrfAndRedirects(`${discoveryConfig.allowedOrigin}/robots.txt`, {
        ...this.fetcherOptions,
        maxRedirects: 3,
      });
      if (robotsRes.status >= 200 && robotsRes.status < 300 && robotsRes.body) {
        parsedRobots = parseRobotsTxt(robotsRes.body);
      }
    } catch {
      // Robots fetch failure is non-fatal
    }

    // Discover sitemaps & seed frontier
    const sitemapUrls = new Set<string>(parsedRobots.sitemaps);
    if (sitemapUrls.size === 0) {
      sitemapUrls.add(`${discoveryConfig.allowedOrigin}/sitemap.xml`);
    }
    await this.seedFromSitemaps(runId, [...sitemapUrls], discoveryConfig, maxPages);

    // Soft 404 Probe on 2 synthetic invalid paths
    const soft404Detected = await this.runSoft404Probe(discoveryConfig.allowedOrigin);

    const inlinkTargets = new Set<string>();
    let pagesCrawled = 0;
    let pagesFailed = 0;

    try {
      while (true) {
        const statusCheck = await this.sql.query(
          `SELECT status FROM seo_intelligence.seo_crawl_runs WHERE id = $1`,
          [runId],
        );
        if (String(statusCheck[0]?.status) === 'cancelled') {
          return await this.finalizeRun(runId, propertyId, 'cancelled', pagesCrawled, pagesFailed, inlinkTargets, soft404Detected);
        }

        await this.repo.recoverExpiredLeases(runId, 3);
        const batch = await this.repo.acquireFrontierBatch(runId, this.leaseOwner, this.batchSize, 90);
        if (batch.length === 0) break;

        for (const item of batch) {
          if (pagesCrawled >= maxPages) {
            await this.sql.query(
              `UPDATE seo_intelligence.seo_crawl_frontier SET status = 'skipped', lease_owner = NULL WHERE id = $1`,
              [item.id],
            );
            continue;
          }

          if (respectRobots) {
            const u = new URL(item.normalizedUrl);
            if (!isUrlAllowedByRobots(`${u.pathname}${u.search}`, parsedRobots)) {
              await this.sql.query(
                `UPDATE seo_intelligence.seo_crawl_frontier SET status = 'skipped', lease_owner = NULL, last_error = 'disallowed by robots.txt' WHERE id = $1`,
                [item.id],
              );
              continue;
            }
          }

          try {
            const res = await fetchWithSsrfAndRedirects(item.normalizedUrl, this.fetcherOptions);
            const isHtml = isAllowedHtmlContentType(res.headers['content-type']);
            const rawSignals = isHtml
              ? extractHtmlSignals(res.body, res.finalUrl)
              : {
                  title: '',
                  metaDescription: '',
                  metaRobots: '',
                  canonicalUrl: '',
                  hreflangs: [],
                  h1List: [],
                  h2List: [],
                  jsonLdBlocks: [],
                  htmlWordCount: 0,
                  mainContentHash: '',
                  internalLinks: [],
                  externalLinks: [],
                };

            let domWordCount: number | null = null;
            let diffScore: number | null = null;
            let renderedHtml: string | undefined;

            if (mode === 'http_plus_js' && isHtml && res.status === 200 && this.renderer) {
              const rendered = await this.renderer.renderPage(res.finalUrl);
              renderedHtml = rendered.renderedHtml;
              const domSignals = extractHtmlSignals(rendered.renderedHtml, rendered.finalUrl);
              const diff = compareHtmlVsDom(rawSignals, domSignals);
              domWordCount = diff.domWordCount;
              diffScore = diff.diffScore;
            }

            const stored = await this.storage.putSnapshot(propertyId, runId, {
              url: item.normalizedUrl,
              finalUrl: res.finalUrl,
              httpStatus: res.status,
              headers: res.headers,
              rawHtml: res.body,
              renderedHtml,
              collectedAt: new Date().toISOString(),
            });

            const pageRows = await this.sql.query(
              `INSERT INTO seo_intelligence.seo_pages (property_id, normalized_url, last_seen_at)
               VALUES ($1, $2, NOW())
               ON CONFLICT (property_id, normalized_url) DO UPDATE SET last_seen_at = NOW()
               RETURNING id`,
              [propertyId, item.normalizedUrl],
            );
            const pageId = Number(pageRows[0].id);

            await this.sql.query(
              `INSERT INTO seo_intelligence.seo_page_snapshots
                 (crawl_run_id, page_id, http_status, final_url, redirect_chain_json,
                  x_robots_tag, meta_robots, canonical_url, title, meta_description,
                  h1_list_json, hreflang_json, jsonld_json, html_word_count,
                  dom_word_count, html_dom_diff_score, internal_links_count,
                  external_links_count, main_content_hash, raw_snapshot_uri)
               VALUES ($1, $2, $3, $4, $5::jsonb, $6, $7, $8, $9, $10, $11::jsonb, $12::jsonb, $13::jsonb, $14, $15, $16, $17, $18, $19, $20)
               ON CONFLICT (crawl_run_id, page_id) DO UPDATE SET
                 http_status = EXCLUDED.http_status,
                 final_url = EXCLUDED.final_url,
                 html_word_count = EXCLUDED.html_word_count,
                 raw_snapshot_uri = EXCLUDED.raw_snapshot_uri`,
              [
                runId,
                pageId,
                res.status,
                res.finalUrl,
                JSON.stringify(res.redirectChain),
                res.headers['x-robots-tag'] || null,
                rawSignals.metaRobots || null,
                rawSignals.canonicalUrl || null,
                rawSignals.title || null,
                rawSignals.metaDescription || null,
                JSON.stringify(rawSignals.h1List),
                JSON.stringify(rawSignals.hreflangs),
                JSON.stringify(rawSignals.jsonLdBlocks),
                rawSignals.htmlWordCount,
                domWordCount,
                diffScore,
                rawSignals.internalLinks.length,
                rawSignals.externalLinks.length,
                rawSignals.mainContentHash || null,
                stored.uri,
              ],
            );

            for (const link of rawSignals.internalLinks) {
              const normalizedLink = normalizeCrawlUrl(link, discoveryConfig);
              if (!normalizedLink) continue;
              inlinkTargets.add(normalizedLink);
              if (item.depth + 1 <= maxDepth) {
                await this.sql.query(
                  `INSERT INTO seo_intelligence.seo_crawl_frontier
                     (crawl_run_id, normalized_url, depth, status, discovered_by)
                   VALUES ($1, $2, $3, 'pending', 'link')
                   ON CONFLICT (crawl_run_id, normalized_url) DO NOTHING`,
                  [runId, normalizedLink, item.depth + 1],
                );
              }
            }

            await this.sql.query(
              `UPDATE seo_intelligence.seo_crawl_frontier
               SET status = 'completed', lease_owner = NULL, lease_expires_at = NULL, updated_at = NOW()
               WHERE id = $1`,
              [item.id],
            );
            pagesCrawled++;
          } catch (err) {
            const outcome = await this.repo.markFrontierRetryOrFail(
              item.id,
              (err as Error).message,
              3,
              1,
            );
            if (outcome === 'failed') pagesFailed++;
          }

          await sleep(this.requestDelayMs);
        }
      }

      return await this.finalizeRun(
        runId,
        propertyId,
        'completed',
        pagesCrawled,
        pagesFailed,
        inlinkTargets,
        soft404Detected,
      );
    } catch {
      await this.sql.query(
        `UPDATE seo_intelligence.seo_crawl_runs SET status = 'failed', finished_at = NOW() WHERE id = $1`,
        [runId],
      );
      return {
        runId,
        status: 'failed',
        pagesDiscovered: 0,
        pagesCrawled,
        pagesFailed,
        soft404Detected,
      };
    }
  }

  private async seedFromSitemaps(
    runId: number,
    initialSitemaps: string[],
    config: UrlDiscoveryConfig,
    maxPages: number,
  ): Promise<void> {
    const queue = [...initialSitemaps];
    const seenSitemaps = new Set<string>();
    let totalQueued = 0;

    while (queue.length > 0 && seenSitemaps.size < 10 && totalQueued < maxPages) {
      const smUrl = queue.shift()!;
      if (seenSitemaps.has(smUrl)) continue;
      seenSitemaps.add(smUrl);

      try {
        const res = await fetchWithSsrfAndRedirects(smUrl, {
          ...this.fetcherOptions,
          maxResponseBytes: 10 * 1024 * 1024,
        });
        if (res.status < 200 || res.status >= 300 || !res.body) continue;
        const parsed = parseSitemapXml(res.body);
        for (const child of parsed.childSitemaps) {
          queue.push(child);
        }
        for (const url of parsed.urls) {
          if (totalQueued >= maxPages) break;
          const norm = normalizeCrawlUrl(url, config);
          if (!norm) continue;
          await this.sql.query(
            `INSERT INTO seo_intelligence.seo_crawl_frontier
               (crawl_run_id, normalized_url, depth, status, discovered_by)
             VALUES ($1, $2, 0, 'pending', 'sitemap')
             ON CONFLICT (crawl_run_id, normalized_url) DO NOTHING`,
            [runId, norm],
          );
          totalQueued++;
        }
      } catch {
        // Sitemap error is non-fatal
      }
    }
  }

  private async runSoft404Probe(origin: string): Promise<boolean> {
    try {
      const probePath = `/__yesode-soft404-probe-${crypto.randomUUID()}`;
      const res = await fetchWithSsrfAndRedirects(`${origin}${probePath}`, {
        ...this.fetcherOptions,
        maxRedirects: 2,
      });
      return res.status === 200;
    } catch {
      return false;
    }
  }

  private async finalizeRun(
    runId: number,
    propertyId: number,
    finalStatus: 'completed' | 'cancelled',
    pagesCrawled: number,
    pagesFailed: number,
    inlinkTargets: Set<string>,
    soft404Detected: boolean,
  ): Promise<CrawlRunReport> {
    const countRows = await this.sql.query(
      `SELECT COUNT(*)::int AS total FROM seo_intelligence.seo_crawl_frontier WHERE crawl_run_id = $1`,
      [runId],
    );
    const pagesDiscovered = Number(countRows[0]?.total || pagesCrawled);

    // Update orphan flags for pages belonging to this property
    const pageRows = await this.sql.query(
      `SELECT id, normalized_url FROM seo_intelligence.seo_pages WHERE property_id = $1`,
      [propertyId],
    );
    for (const p of pageRows) {
      const url = String(p.normalized_url);
      const isRoot = new URL(url).pathname === '/';
      const isOrphan = !isRoot && !inlinkTargets.has(url);
      await this.sql.query(
        `UPDATE seo_intelligence.seo_pages SET is_orphan = $1 WHERE id = $2`,
        [isOrphan, Number(p.id)],
      );
    }

    await this.sql.query(
      `UPDATE seo_intelligence.seo_crawl_runs
       SET status = $2,
           pages_discovered = $3,
           pages_crawled = $4,
           pages_failed = $5,
           finished_at = NOW()
       WHERE id = $1`,
      [runId, finalStatus, pagesDiscovered, pagesCrawled, pagesFailed],
    );

    if (finalStatus === 'completed') {
      await new SeoAuditService(this.sql).evaluateAndPersistRun(runId, soft404Detected);
    }

    return {
      runId,
      status: finalStatus,
      pagesDiscovered,
      pagesCrawled,
      pagesFailed,
      soft404Detected,
    };
  }
}
