import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import type { ITelemetryBufferPort } from '../../apps/console/src/observatory/domain/ObservatoryPorts.ts';
import {
  ensureObservatorySchema,
  resetSchemaCacheForTests,
  type SqlQueryRunner,
} from '../../apps/console/src/observatory/infrastructure/db/ObservatorySchemaBootstrap.ts';

function createFakeUpstashBuffer(initialCache: Record<string, unknown> = {}): {
  buffer: ITelemetryBufferPort;
  cacheStore: Map<string, unknown>;
} {
  const cacheStore = new Map<string, unknown>(Object.entries(initialCache));
  const buffer = {
    backendKind: 'upstash_redis' as const,
    isConfigured: () => true,
    async getCachedJson<T>(key: string): Promise<T | null> {
      return (cacheStore.has(key) ? (cacheStore.get(key) as T) : null);
    },
    async setCachedJson<T>(key: string, value: T): Promise<void> {
      cacheStore.set(key, value);
    },
  } as unknown as ITelemetryBufferPort;

  return { buffer, cacheStore };
}

function createPGliteRunner(db: PGlite): SqlQueryRunner {
  return {
    async query(sql: string, params?: unknown[]) {
      const trimmed = sql.trim();
      // PGlite exec() supports DO $$ ... END $$ blocks cleanly without prepared-statement limits
      if (/^DO\s+\$\$/i.test(trimmed) && (!params || params.length === 0)) {
        await db.exec(trimmed);
        return [];
      }
      const res = await db.query<Record<string, unknown>>(trimmed, params);
      return res.rows;
    },
  };
}

function splitSqlStatements(sqlContent: string): string[] {
  const withoutLineComments = sqlContent
    .split(/\r?\n/)
    .filter((line) => !line.trim().startsWith('--'))
    .join('\n');

  const statements: string[] = [];
  let current = '';
  let inSingleQuote = false;
  let inDollarBlock = false;

  for (let i = 0; i < withoutLineComments.length; i++) {
    const char = withoutLineComments[i];
    const next = i + 1 < withoutLineComments.length ? withoutLineComments[i + 1] : '';
    const prev = i > 0 ? withoutLineComments[i - 1] : '';

    if (!inSingleQuote && char === '$' && next === '$') {
      inDollarBlock = !inDollarBlock;
      current += '$$';
      i += 1;
      continue;
    }

    if (!inDollarBlock && char === "'" && prev !== '\\') {
      inSingleQuote = !inSingleQuote;
    }

    if (char === ';' && !inSingleQuote && !inDollarBlock) {
      const trimmed = current.trim();
      if (trimmed) statements.push(trimmed);
      current = '';
    } else {
      current += char;
    }
  }

  const tail = current.trim();
  if (tail) statements.push(tail);
  return statements;
}

test('Real Postgres (empty DB): ensureObservatorySchema bootstraps from 0 tables without relation errors', async () => {
  resetSchemaCacheForTests();
  const db = new PGlite();
  const runner = createPGliteRunner(db);
  const { buffer, cacheStore } = createFakeUpstashBuffer();

  try {
    await ensureObservatorySchema('postgres://pglite-empty', buffer, runner);

    const services = await db.query<{ slug: string; is_enabled: boolean }>(
      `SELECT slug, is_enabled FROM public.observatory_services ORDER BY slug`
    );
    const slugs = services.rows.map((r) => r.slug);
    assert.deepEqual(slugs, [
      'moven',
      'see-you',
      'wedding-photos',
      'wedding-web',
      'yesode',
      'yesode-console',
      'yesode-labs',
      'yesode-portal',
    ]);

    const labsRow = services.rows.find((r) => r.slug === 'yesode-labs');
    const consoleRow = services.rows.find((r) => r.slug === 'yesode-console');
    assert.equal(labsRow?.is_enabled, false);
    assert.equal(consoleRow?.is_enabled, false);
    assert.equal(cacheStore.get('schema_v7_ready'), true);
  } finally {
    await db.close();
  }
});

test('Real Postgres (legacy DB): ensureObservatorySchema ignores schema_v4_ready, preserves rows, and applies migration 004 concurrently', async () => {
  resetSchemaCacheForTests();
  const db = new PGlite();
  const runner = createPGliteRunner(db);
  const { buffer, cacheStore } = createFakeUpstashBuffer({ schema_v4_ready: true });

  try {
    // Bootstrap legacy schema from 001 + 002 + 003 + v4 tables (without yesode-labs)
    for (const file of [
      '001_observatory_init.sql',
      '002_observatory_admin_users.sql',
      '003_observatory_multi_admin.sql',
    ]) {
      const sqlContent = fs.readFileSync(
        path.resolve(process.cwd(), 'apps', 'console', 'database', 'migrations', file),
        'utf8'
      );
      for (const stmt of splitSqlStatements(sqlContent)) {
        await runner.query(stmt);
      }
    }

    await db.exec(`
      CREATE TABLE IF NOT EXISTS observatory_security_config (
        config_key TEXT PRIMARY KEY,
        secret_value TEXT NOT NULL,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE TABLE IF NOT EXISTS observatory_refresh_tokens (
        id BIGSERIAL PRIMARY KEY,
        admin_id BIGINT NOT NULL REFERENCES observatory_admin_users(id) ON DELETE CASCADE,
        family_id TEXT NOT NULL,
        token_hash TEXT NOT NULL UNIQUE,
        expires_at TIMESTAMPTZ NOT NULL,
        rotated_at TIMESTAMPTZ,
        revoked_at TIMESTAMPTZ,
        replaced_by_hash TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        ip_hash TEXT,
        user_agent TEXT
      );
    `);

    // Confirm legacy constraint rejects yesode-labs before migration
    await assert.rejects(
      db.query(
        `INSERT INTO public.observatory_services (slug, display_name, base_url, health_url)
         VALUES ('yesode-labs', 'Yesode Labs', 'https://labs.yesode.com', 'https://labs.yesode.com/api/health')`
      )
    );

    // Concurrent calls against legacy DB with stale schema_v4_ready in Redis
    await Promise.all([
      ensureObservatorySchema('postgres://pglite-legacy', buffer, runner),
      ensureObservatorySchema('postgres://pglite-legacy', buffer, runner),
    ]);

    const services = await db.query<{ slug: string; is_enabled: boolean }>(
      `SELECT slug, is_enabled FROM public.observatory_services ORDER BY slug`
    );
    assert.equal(services.rows.length, 8);
    const labsRow = services.rows.find((r) => r.slug === 'yesode-labs');
    const consoleRow = services.rows.find((r) => r.slug === 'yesode-console');
    assert.equal(labsRow?.is_enabled, false);
    assert.equal(consoleRow?.is_enabled, false);
    assert.equal(cacheStore.get('schema_v7_ready'), true);
  } finally {
    await db.close();
  }
});

test('Real Postgres (SQL file 004): executes cleanly and idempotently over 001+002+003 legacy schema', async () => {
  const db = new PGlite();
  const runner = createPGliteRunner(db);

  try {
    for (const file of [
      '001_observatory_init.sql',
      '002_observatory_admin_users.sql',
      '003_observatory_multi_admin.sql',
      '004_observatory_yesode_labs.sql',
      '004_observatory_yesode_labs.sql', // run twice to assert idempotency
    ]) {
      const sqlContent = fs.readFileSync(
        path.resolve(process.cwd(), 'apps', 'console', 'database', 'migrations', file),
        'utf8'
      );
      for (const stmt of splitSqlStatements(sqlContent)) {
        await runner.query(stmt);
      }
    }

    const services = await db.query<{ slug: string; is_enabled: boolean }>(
      `SELECT slug, is_enabled FROM public.observatory_services WHERE slug = 'yesode-labs'`
    );
    assert.equal(services.rows.length, 1);
    assert.equal(services.rows[0].is_enabled, false);
  } finally {
    await db.close();
  }
});
