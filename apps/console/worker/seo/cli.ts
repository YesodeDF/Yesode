import 'dotenv/config';
import { createNeonSqlRunner } from '../../src/internal-os/InternalOsDb.ts';
import { ensureSeoSchema } from '../../src/seo/infrastructure/db/SeoSchemaBootstrap.ts';
import { resolveSnapshotStorageFromEnv } from '../../src/seo/infrastructure/storage/SnapshotStorageAdapters.ts';
import { CrawlWorker } from './CrawlWorker.ts';
import { PlaywrightRenderer } from './PlaywrightRenderer.ts';

async function main(): Promise<void> {
  const runIdArg = process.argv.find((a) => a.startsWith('--run-id='))?.split('=')[1];
  const sql = createNeonSqlRunner();
  await ensureSeoSchema(sql);

  let targetRunId = runIdArg ? Number.parseInt(runIdArg, 10) : 0;
  if (!targetRunId) {
    const queued = await sql.query(
      `SELECT id FROM seo_intelligence.seo_crawl_runs WHERE status = 'queued' ORDER BY id ASC LIMIT 1`,
    );
    if (!queued[0]) {
      console.log('[seo:worker] No queued crawl runs found.');
      return;
    }
    targetRunId = Number(queued[0].id);
  }

  const renderer = new PlaywrightRenderer();
  try {
    const worker = new CrawlWorker(sql, resolveSnapshotStorageFromEnv(), { renderer });
    const report = await worker.executeRun(targetRunId);
    console.log('[seo:worker] Completed:', JSON.stringify(report));
  } finally {
    await renderer.close();
  }
}

main().catch((err) => {
  console.error('[seo:worker] Fatal error:', err);
  process.exit(1);
});
