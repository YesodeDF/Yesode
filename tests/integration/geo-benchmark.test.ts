import test from 'node:test';
import assert from 'node:assert/strict';
import { PGlite } from '@electric-sql/pglite';
import type { InternalSqlRunner } from '../../apps/console/src/internal-os/InternalOsDb.ts';
import {
  ensureSeoSchema,
  resetSeoSchemaCacheForTests,
} from '../../apps/console/src/seo/infrastructure/db/SeoSchemaBootstrap.ts';
import { GeoBenchmarkRepository } from '../../apps/console/src/seo/infrastructure/db/GeoBenchmarkRepository.ts';
import { computeGeoCohortMetrics } from '../../apps/console/src/seo/domain/geoBenchmark.ts';

function createPGliteRunner(db: PGlite): InternalSqlRunner {
  return {
    async query(sql: string, params?: unknown[]) {
      const res = await db.query(sql, params);
      return res.rows as Array<Record<string, unknown>>;
    },
  };
}

test('GEO Domain: computeGeoCohortMetrics isolates pending/error from valid denominator and separates AI Overviews vs AI Mode', () => {
  const metrics = computeGeoCohortMetrics(
    [
      {
        engineSurface: 'chatgpt',
        collectionStatus: 'collected',
        mentionedBrand: true,
        citedDomain: true,
        brandAccurate: true,
        competitors: ['CompA', 'CompB'],
        sourceDomains: ['yesode.com', 'github.com'],
      },
      {
        engineSurface: 'google_ai_overviews',
        collectionStatus: 'collected',
        mentionedBrand: false,
        citedDomain: false,
        brandAccurate: false,
        competitors: ['CompA'],
        sourceDomains: ['clutch.co'],
      },
      {
        engineSurface: 'google_ai_mode',
        collectionStatus: 'no_answer',
        mentionedBrand: false,
        citedDomain: false,
        brandAccurate: false,
        competitors: [],
        sourceDomains: [],
      },
      {
        engineSurface: 'perplexity',
        collectionStatus: 'error',
        mentionedBrand: false,
        citedDomain: false,
        brandAccurate: false,
        competitors: [],
        sourceDomains: [],
      },
      {
        engineSurface: 'claude',
        collectionStatus: 'pending',
        mentionedBrand: false,
        citedDomain: false,
        brandAccurate: false,
        competitors: [],
        sourceDomains: [],
      },
    ],
    90,
    'yesode.com',
  );

  assert.equal(metrics.expectedObservations, 90);
  assert.equal(metrics.completedObservations, 4);
  assert.equal(metrics.validCollected, 3);
  assert.equal(metrics.errorCount, 1);
  assert.equal(metrics.mentionRatePct, 33);
  assert.equal(metrics.citationRatePct, 33);
  assert.equal(metrics.brandAccuracyPct, 100);
  assert.equal(metrics.competitorMentionsCount, 3);
  assert.equal(metrics.shareOfVoicePct, 25);
  assert.equal(metrics.ownSourcesCount, 1);
  assert.equal(metrics.totalSourcesCount, 3);
  assert.equal(metrics.sourceSharePct, 33);
  assert.equal(metrics.bySurface.length, 6);
});

test('GEO Benchmark (PGlite): creates isolated 15x6 runs for Yesode and Moven with deduplicated source URLs', async () => {
  resetSeoSchemaCacheForTests();
  const db = new PGlite();
  const sql = createPGliteRunner(db);

  try {
    await ensureSeoSchema(sql);

    const yesodeProp = await sql.query(
      `INSERT INTO seo_intelligence.seo_properties (name, base_url, group_key, verification_status)
       VALUES ('Yesode', 'https://yesode.com', 'yesode-core', 'verified_owner')
       RETURNING id`,
    );
    const movenProp = await sql.query(
      `INSERT INTO seo_intelligence.seo_properties (name, base_url, group_key, verification_status)
       VALUES ('Moven', 'https://somosmoven.org', 'external', 'verified_owner')
       RETURNING id`,
    );
    const yesodeId = Number(yesodeProp[0].id);
    const movenId = Number(movenProp[0].id);

    const repo = new GeoBenchmarkRepository(sql);
    const yesodeRun = await repo.createRun({
      propertyId: yesodeId,
      startedByEmail: 'admin@yesode.com',
    });
    const movenRun = await repo.createRun({
      propertyId: movenId,
      startedByEmail: 'admin@yesode.com',
    });

    assert.equal(yesodeRun.expectedObservations, 90);
    assert.equal(yesodeRun.completedObservations, 0);
    assert.equal(movenRun.expectedObservations, 90);

    const yesodeDetailBefore = await repo.getRunDetail(yesodeRun.id);
    assert.ok(yesodeDetailBefore);
    assert.equal(yesodeDetailBefore.prompts.length, 15);
    assert.equal(yesodeDetailBefore.observations.length, 90);

    const firstPromptId = yesodeDetailBefore.prompts[0].id;
    const saved = await repo.upsertObservation({
      runId: yesodeRun.id,
      promptDefinitionId: firstPromptId,
      engineSurface: 'google_ai_overviews',
      collectionStatus: 'collected',
      modelVersion: 'Gemini 2.5',
      mentionedBrand: true,
      citedDomain: true,
      brandAccurate: true,
      mentionPosition: 1,
      answerSummary: 'Yesode citada como consultoria de engenharia enterprise.',
      competitors: ['Consultoria X'],
      sourceUrls: [
        'https://yesode.com/pt/sobre#filipe',
        'https://yesode.com/pt/sobre#davi',
        'https://github.com/YesodeDF',
      ],
      collectedByEmail: 'admin@yesode.com',
    });
    assert.equal(saved.completedObservations, 1);

    const yesodeDetailAfter = await repo.getRunDetail(yesodeRun.id);
    const movenDetailAfter = await repo.getRunDetail(movenRun.id);
    assert.equal(yesodeDetailAfter?.metrics.mentionedCount, 1);
    assert.equal(yesodeDetailAfter?.metrics.ownSourcesCount, 1);
    assert.equal(yesodeDetailAfter?.metrics.totalSourcesCount, 2);
    assert.equal(movenDetailAfter?.metrics.completedObservations, 0);
    assert.equal(movenDetailAfter?.metrics.mentionedCount, 0);
  } finally {
    await db.close();
  }
});
