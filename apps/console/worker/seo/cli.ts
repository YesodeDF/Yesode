import 'dotenv/config';
import { createNeonSqlRunner } from '../../src/internal-os/InternalOsDb.ts';
import { ensureSeoSchema } from '../../src/seo/infrastructure/db/SeoSchemaBootstrap.ts';
import { resolveSnapshotStorageFromEnv } from '../../src/seo/infrastructure/storage/SnapshotStorageAdapters.ts';
import { CrawlWorker } from './CrawlWorker.ts';
import { PlaywrightRenderer } from './PlaywrightRenderer.ts';

async function main() {
  const sql = createNeonSqlRunner();
  await ensureSeoSchema(sql);

  const runIdArg = process.argv.find((arg) => arg.startsWith('--run-id='))?.split('=')[1]?.trim();
  let targetRunId = 0;
  if (runIdArg) {
    if (!/^[0-9]+$/.test(runIdArg)) {
      throw new Error(`Invalid --run-id="${runIdArg}": expected positive integer.`);
    }
    targetRunId = Number.parseInt(runIdArg, 10);
  }

  let runMode = 'http_only';
  if (!targetRunId) {
    const picked = await sql.query(
      `SELECT id, mode
       FROM seo_intelligence.seo_crawl_runs
       WHERE status IN ('queued', 'paused')
          OR (
            status = 'running'
            AND (worker_heartbeat_at IS NULL OR worker_heartbeat_at < NOW() - interval '3 minutes')
          )
       ORDER BY
         CASE WHEN status = 'running' THEN 0 WHEN status = 'paused' THEN 1 ELSE 2 END ASC,
         id ASC
       LIMIT 1`,
    );
    if (!picked[0]) {
      console.log('[seo-worker] No queued, paused, or stale crawl runs found.');
      return;
    }
    targetRunId = Number(picked[0].id);
    runMode = String(picked[0].mode || 'http_only');
  } else {
    const found = await sql.query(
      `SELECT id, mode FROM seo_intelligence.seo_crawl_runs WHERE id = $1 LIMIT 1`,
      [targetRunId],
    );
    if (!found[0]) {
      throw new Error(`Crawl run #${targetRunId} not found.`);
    }
    runMode = String(found[0].mode || 'http_only');
  }

  const renderer = runMode === 'http_plus_js' ? new PlaywrightRenderer() : undefined;
  try {
    const worker = new CrawlWorker(sql, resolveSnapshotStorageFromEnv(), {
      renderer,
    });
    const report = await worker.executeRun(targetRunId);
    console.log('[seo-worker] Finished crawl run:', JSON.stringify(report));
  } finally {
    if (renderer) {
      await renderer.close().catch(() => {});
    }
  }
}

main().catch((err) => {
  console.error('[seo-worker] Fatal error:', err);
  process.exit(1);
});
