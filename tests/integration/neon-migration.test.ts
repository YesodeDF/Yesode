import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import type { ITelemetryBufferPort } from '../../src/modules/observatory/domain/ObservatoryPorts.ts';
import {
  ensureObservatorySchema,
  resetSchemaCacheForTests,
} from '../../src/modules/observatory/infrastructure/db/ObservatorySchemaBootstrap.ts';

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

test('Neon migration 004: runs idempotently on legacy schema without recreating tables and ignores stale schema_v4_ready', async () => {
  resetSchemaCacheForTests();
  const { buffer, cacheStore } = createFakeUpstashBuffer({ schema_v4_ready: true });

  let constraintUpdated = false;
  let labsSeeded = false;
  const executedStatements: string[] = [];

  const mockSql = {
    async query(sql: string) {
      executedStatements.push(sql);
      if (sql.includes('to_regclass')) {
        return [
          {
            ready: true,
            guards_ready: true,
            admin_ready: true,
            sec_ready: true,
            admin_email_idx_ready: true,
            refresh_ready: true,
            labs_seeded: labsSeeded,
            labs_constraint_ready: constraintUpdated,
          },
        ];
      }
      if (sql.includes('observatory_services_slug_check') && sql.includes('ALTER TABLE')) {
        constraintUpdated = true;
        return [];
      }
      if (sql.includes('INSERT INTO public.observatory_services') && sql.includes('yesode-labs')) {
        labsSeeded = true;
        return [];
      }
      return [];
    },
  };

  // Concurrent cold-start calls against an already-provisioned legacy Neon DB
  await Promise.all([
    ensureObservatorySchema('postgres://mock', buffer, mockSql),
    ensureObservatorySchema('postgres://mock', buffer, mockSql),
  ]);

  assert.equal(constraintUpdated, true, 'Constraint should be updated on legacy DB');
  assert.equal(labsSeeded, true, 'yesode-labs should be inserted on legacy DB');
  assert.equal(cacheStore.get('schema_v5_ready'), true, 'v5 cache key should be set');

  const createTableCalls = executedStatements.filter((s) =>
    /CREATE\s+TABLE/i.test(s)
  );
  assert.equal(
    createTableCalls.length,
    0,
    'Migration on existing schema must not run CREATE TABLE'
  );

  const checkQueries = executedStatements.filter((s) => s.includes('to_regclass'));
  assert.equal(
    checkQueries.length,
    1,
    'Concurrent calls must share one in-flight migration execution'
  );

  // Verify SQL migration file 004_observatory_yesode_labs.sql matches invariants
  const sqlFilePath = path.resolve(
    process.cwd(),
    'database/migrations/004_observatory_yesode_labs.sql'
  );
  assert.equal(fs.existsSync(sqlFilePath), true, '004_observatory_yesode_labs.sql must exist');
  const sqlFile = fs.readFileSync(sqlFilePath, 'utf8');
  assert.match(sqlFile, /pg_advisory_xact_lock/);
  assert.match(sqlFile, /yesode-labs/);
  assert.match(sqlFile, /ON CONFLICT \(slug\) DO NOTHING/i);
  assert.doesNotMatch(sqlFile, /CREATE\s+TABLE|DROP\s+TABLE/i);
});
