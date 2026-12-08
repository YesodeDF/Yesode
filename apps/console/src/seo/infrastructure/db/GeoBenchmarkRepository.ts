import type { InternalSqlRunner } from '../../../internal-os/InternalOsDb.ts';
import {
  GEO_ENGINE_SURFACES,
  computeGeoCohortMetrics,
  normalizeSourceUrl,
  surfaceToEngineFamily,
  type GeoCohortMetrics,
  type GeoCollectionStatus,
  type GeoEngineSurface,
} from '../../domain/geoBenchmark.ts';

export interface GeoPromptDefinitionRow {
  id: number;
  promptKey: string;
  version: number;
  category: string;
  language: string;
  market: string;
  promptText: string;
}

export interface GeoBenchmarkRunRow {
  id: number;
  companyId: number | null;
  propertyId: number;
  propertyName: string;
  propertyBaseUrl: string;
  title: string;
  status: string;
  market: string;
  locale: string;
  promptSetVersion: number;
  methodology: string;
  expectedObservations: number;
  completedObservations: number;
  startedByEmail: string | null;
  startedAt: string;
  completedAt: string | null;
}

export interface GeoObservationRow {
  id: number;
  runId: number;
  propertyId: number;
  promptDefinitionId: number;
  engine: string;
  engineSurface: GeoEngineSurface;
  modelVersion: string | null;
  collectionStatus: GeoCollectionStatus;
  mentionedBrand: boolean;
  citedDomain: boolean;
  brandAccurate: boolean;
  mentionPosition: number | null;
  answerSummary: string;
  competitors: string[];
  collectionContext: Record<string, unknown>;
  sources: Array<{ url: string; domain: string; title: string; position: number | null }>;
  collectedByEmail: string | null;
  collectedAt: string;
}

export class GeoBenchmarkRepository {
  private readonly sql: InternalSqlRunner;

  constructor(sql: InternalSqlRunner) {
    this.sql = sql;
  }

  public async listRuns(propertyId?: number): Promise<GeoBenchmarkRunRow[]> {
    const where = propertyId ? `WHERE r.property_id = $1` : '';
    const params = propertyId ? [propertyId] : [];
    const rows = await this.sql.query(
      `SELECT r.*, p.name AS property_name, p.base_url AS property_base_url
       FROM seo_intelligence.geo_benchmark_runs r
       JOIN seo_intelligence.seo_properties p ON p.id = r.property_id
       ${where}
       ORDER BY r.id DESC
       LIMIT 50`,
      params,
    );
    return rows.map((r) => ({
      id: Number(r.id),
      companyId: r.company_id != null ? Number(r.company_id) : null,
      propertyId: Number(r.property_id),
      propertyName: String(r.property_name),
      propertyBaseUrl: String(r.property_base_url),
      title: String(r.title || ''),
      status: String(r.status),
      market: String(r.market),
      locale: String(r.locale),
      promptSetVersion: Number(r.prompt_set_version),
      methodology: String(r.methodology),
      expectedObservations: Number(r.expected_observations),
      completedObservations: Number(r.completed_observations),
      startedByEmail: r.started_by_email ? String(r.started_by_email) : null,
      startedAt: new Date(String(r.started_at)).toISOString(),
      completedAt: r.completed_at ? new Date(String(r.completed_at)).toISOString() : null,
    }));
  }

  public async createRun(input: {
    propertyId: number;
    title?: string;
    market?: string;
    locale?: string;
    startedByEmail: string;
  }): Promise<GeoBenchmarkRunRow> {
    const propRows = await this.sql.query(
      `SELECT id, name, base_url, company_id FROM seo_intelligence.seo_properties WHERE id = $1 LIMIT 1`,
      [input.propertyId],
    );
    if (!propRows[0]) {
      throw new Error('Property not found.');
    }
    const prompts = await this.sql.query(
      `SELECT id FROM seo_intelligence.geo_prompt_definitions WHERE is_active = TRUE AND version = 1 ORDER BY id ASC`,
    );
    const expectedObservations = prompts.length * GEO_ENGINE_SURFACES.length;
    const title =
      input.title?.trim() ||
      `Rodada GEO · ${String(propRows[0].name)} (${new Date().toISOString().slice(0, 10)})`;

    const inserted = await this.sql.query(
      `INSERT INTO seo_intelligence.geo_benchmark_runs (
         company_id, property_id, title, status, market, locale, prompt_set_version, methodology, expected_observations, completed_observations, started_by_email
       ) VALUES ($1, $2, $3, 'running', $4, $5, 1, 'manual', $6, 0, $7)
       RETURNING id`,
      [
        propRows[0].company_id ?? null,
        input.propertyId,
        title,
        input.market || 'BR',
        input.locale || 'pt-BR',
        expectedObservations,
        input.startedByEmail,
      ],
    );
    const runId = Number(inserted[0].id);

    for (const pr of prompts) {
      for (const surface of GEO_ENGINE_SURFACES) {
        await this.sql.query(
          `INSERT INTO seo_intelligence.geo_observations (
             run_id, property_id, prompt_definition_id, engine, engine_surface, collection_status
           ) VALUES ($1, $2, $3, $4, $5, 'pending')
           ON CONFLICT (run_id, prompt_definition_id, engine_surface) DO NOTHING`,
          [runId, input.propertyId, Number(pr.id), surfaceToEngineFamily(surface), surface],
        );
      }
    }

    const runs = await this.listRuns(input.propertyId);
    const created = runs.find((r) => r.id === runId);
    if (!created) throw new Error('Failed to load created GEO run.');
    return created;
  }

  public async getRunDetail(runId: number): Promise<{
    run: GeoBenchmarkRunRow;
    prompts: GeoPromptDefinitionRow[];
    observations: GeoObservationRow[];
    metrics: GeoCohortMetrics;
  } | null> {
    const runRows = await this.sql.query(
      `SELECT r.*, p.name AS property_name, p.base_url AS property_base_url
       FROM seo_intelligence.geo_benchmark_runs r
       JOIN seo_intelligence.seo_properties p ON p.id = r.property_id
       WHERE r.id = $1 LIMIT 1`,
      [runId],
    );
    if (!runRows[0]) return null;
    const r = runRows[0];
    const run: GeoBenchmarkRunRow = {
      id: Number(r.id),
      companyId: r.company_id != null ? Number(r.company_id) : null,
      propertyId: Number(r.property_id),
      propertyName: String(r.property_name),
      propertyBaseUrl: String(r.property_base_url),
      title: String(r.title || ''),
      status: String(r.status),
      market: String(r.market),
      locale: String(r.locale),
      promptSetVersion: Number(r.prompt_set_version),
      methodology: String(r.methodology),
      expectedObservations: Number(r.expected_observations),
      completedObservations: Number(r.completed_observations),
      startedByEmail: r.started_by_email ? String(r.started_by_email) : null,
      startedAt: new Date(String(r.started_at)).toISOString(),
      completedAt: r.completed_at ? new Date(String(r.completed_at)).toISOString() : null,
    };

    const [promptRows, obsRows, sourceRows] = await Promise.all([
      this.sql.query(
        `SELECT id, prompt_key, version, category, language, market, prompt_text
         FROM seo_intelligence.geo_prompt_definitions
         WHERE version = $1 AND is_active = TRUE
         ORDER BY id ASC`,
        [run.promptSetVersion],
      ),
      this.sql.query(
        `SELECT * FROM seo_intelligence.geo_observations WHERE run_id = $1 ORDER BY prompt_definition_id ASC, id ASC`,
        [runId],
      ),
      this.sql.query(
        `SELECT s.* FROM seo_intelligence.geo_observation_sources s
         JOIN seo_intelligence.geo_observations o ON o.id = s.observation_id
         WHERE o.run_id = $1
         ORDER BY s.id ASC`,
        [runId],
      ),
    ]);

    const sourcesByObs = new Map<
      number,
      Array<{ url: string; domain: string; title: string; position: number | null }>
    >();
    for (const s of sourceRows) {
      const obsId = Number(s.observation_id);
      const list = sourcesByObs.get(obsId) || [];
      list.push({
        url: String(s.url),
        domain: String(s.domain),
        title: String(s.title || ''),
        position: s.position != null ? Number(s.position) : null,
      });
      sourcesByObs.set(obsId, list);
    }

    const observations: GeoObservationRow[] = obsRows.map((o) => {
      const obsId = Number(o.id);
      const competitors = Array.isArray(o.competitors_json)
        ? (o.competitors_json as unknown[]).map(String)
        : [];
      const ctx =
        o.collection_context_json && typeof o.collection_context_json === 'object'
          ? (o.collection_context_json as Record<string, unknown>)
          : {};
      return {
        id: obsId,
        runId: Number(o.run_id),
        propertyId: Number(o.property_id),
        promptDefinitionId: Number(o.prompt_definition_id),
        engine: String(o.engine),
        engineSurface: String(o.engine_surface) as GeoEngineSurface,
        modelVersion: o.model_version ? String(o.model_version) : null,
        collectionStatus: String(o.collection_status) as GeoCollectionStatus,
        mentionedBrand: Boolean(o.mentioned_brand),
        citedDomain: Boolean(o.cited_domain),
        brandAccurate: Boolean(o.brand_accurate),
        mentionPosition: o.mention_position != null ? Number(o.mention_position) : null,
        answerSummary: String(o.answer_summary || ''),
        competitors,
        collectionContext: ctx,
        sources: sourcesByObs.get(obsId) || [],
        collectedByEmail: o.collected_by_email ? String(o.collected_by_email) : null,
        collectedAt: new Date(String(o.collected_at)).toISOString(),
      };
    });

    const ownHost = (() => {
      try {
        return new URL(run.propertyBaseUrl).hostname;
      } catch {
        return '';
      }
    })();

    const metrics = computeGeoCohortMetrics(
      observations.map((o) => ({
        engineSurface: o.engineSurface,
        collectionStatus: o.collectionStatus,
        mentionedBrand: o.mentionedBrand,
        citedDomain: o.citedDomain,
        brandAccurate: o.brandAccurate,
        competitors: o.competitors,
        sourceDomains: o.sources.map((s) => s.domain),
      })),
      run.expectedObservations,
      ownHost,
    );

    return {
      run,
      prompts: promptRows.map((p) => ({
        id: Number(p.id),
        promptKey: String(p.prompt_key),
        version: Number(p.version),
        category: String(p.category),
        language: String(p.language),
        market: String(p.market),
        promptText: String(p.prompt_text),
      })),
      observations,
      metrics,
    };
  }

  public async upsertObservation(input: {
    runId: number;
    promptDefinitionId: number;
    engineSurface: GeoEngineSurface;
    collectionStatus: GeoCollectionStatus;
    modelVersion?: string;
    mentionedBrand: boolean;
    citedDomain: boolean;
    brandAccurate: boolean;
    mentionPosition?: number | null;
    answerSummary?: string;
    competitors?: string[];
    sourceUrls?: string[];
    collectionContext?: Record<string, unknown>;
    collectedByEmail: string;
  }): Promise<{ observationId: number; completedObservations: number }> {
    const runRows = await this.sql.query(
      `SELECT id, property_id, expected_observations FROM seo_intelligence.geo_benchmark_runs WHERE id = $1 LIMIT 1`,
      [input.runId],
    );
    if (!runRows[0]) {
      throw new Error('GEO benchmark run not found.');
    }
    const propertyId = Number(runRows[0].property_id);
    const expected = Number(runRows[0].expected_observations);
    const engine = surfaceToEngineFamily(input.engineSurface);
    const cleanCompetitors = (input.competitors || []).map((c) => c.trim()).filter(Boolean);

    const obsRows = await this.sql.query(
      `INSERT INTO seo_intelligence.geo_observations (
         run_id, property_id, prompt_definition_id, engine, engine_surface, model_version,
         collection_status, mentioned_brand, cited_domain, brand_accurate, mention_position,
         answer_summary, competitors_json, collection_context_json, collected_by_email, collected_at
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13::jsonb, $14::jsonb, $15, NOW())
       ON CONFLICT (run_id, prompt_definition_id, engine_surface)
       DO UPDATE SET
         model_version = EXCLUDED.model_version,
         collection_status = EXCLUDED.collection_status,
         mentioned_brand = EXCLUDED.mentioned_brand,
         cited_domain = EXCLUDED.cited_domain,
         brand_accurate = EXCLUDED.brand_accurate,
         mention_position = EXCLUDED.mention_position,
         answer_summary = EXCLUDED.answer_summary,
         competitors_json = EXCLUDED.competitors_json,
         collection_context_json = EXCLUDED.collection_context_json,
         collected_by_email = EXCLUDED.collected_by_email,
         collected_at = NOW()
       RETURNING id`,
      [
        input.runId,
        propertyId,
        input.promptDefinitionId,
        engine,
        input.engineSurface,
        input.modelVersion?.trim() || null,
        input.collectionStatus,
        input.mentionedBrand,
        input.citedDomain,
        input.brandAccurate,
        input.mentionPosition ?? null,
        input.answerSummary?.trim() || '',
        JSON.stringify(cleanCompetitors),
        JSON.stringify(input.collectionContext || {}),
        input.collectedByEmail,
      ],
    );
    const observationId = Number(obsRows[0].id);

    await this.sql.query(
      `DELETE FROM seo_intelligence.geo_observation_sources WHERE observation_id = $1`,
      [observationId],
    );
    const seenUrls = new Set<string>();
    let idx = 1;
    for (const raw of input.sourceUrls || []) {
      const normalized = normalizeSourceUrl(raw);
      if (!normalized || seenUrls.has(normalized.url)) continue;
      seenUrls.add(normalized.url);
      await this.sql.query(
        `INSERT INTO seo_intelligence.geo_observation_sources (observation_id, url, domain, position)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (observation_id, url) DO NOTHING`,
        [observationId, normalized.url, normalized.domain, idx++],
      );
    }

    const countRows = await this.sql.query(
      `SELECT COUNT(*)::int AS completed FROM seo_intelligence.geo_observations WHERE run_id = $1 AND collection_status != 'pending'`,
      [input.runId],
    );
    const completed = Number(countRows[0]?.completed || 0);
    const nextStatus = completed >= expected ? 'completed' : 'running';
    await this.sql.query(
      `UPDATE seo_intelligence.geo_benchmark_runs
       SET completed_observations = $2,
           status = $3,
           completed_at = CASE WHEN $3 = 'completed' THEN NOW() ELSE completed_at END
       WHERE id = $1`,
      [input.runId, completed, nextStatus],
    );

    return { observationId, completedObservations: completed };
  }
}
