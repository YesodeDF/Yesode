import test from 'node:test';
import assert from 'node:assert/strict';
import { PGlite } from '@electric-sql/pglite';
import {
  resolveUnitOfWork,
  type SqlExecutor,
  type SqlRow,
} from '../../apps/console/src/platform/persistence/UnitOfWork.ts';
import { AuditLogService } from '../../apps/console/src/audit/AuditLogService.ts';

function createPgliteExecutor(db: PGlite): SqlExecutor {
  return {
    async query<T extends SqlRow = SqlRow>(sqlText: string, params: unknown[] = []): Promise<T[]> {
      const res = await db.query(sqlText, params);
      return (res.rows || []) as T[];
    },
  };
}

test('Fase 1 UnitOfWork: commits multi-write + audit atomically and rolls back completely on failure', async () => {
  const db = new PGlite();
  await db.exec(`
    CREATE SCHEMA IF NOT EXISTS internal_os;
    CREATE TABLE internal_os.audit_logs (
      id BIGSERIAL PRIMARY KEY,
      actor_user_id INTEGER,
      actor_email TEXT,
      entity_type TEXT NOT NULL,
      entity_id TEXT NOT NULL,
      action TEXT NOT NULL,
      summary JSONB NOT NULL DEFAULT '{}'::jsonb,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE TABLE internal_os.balances (
      id INTEGER PRIMARY KEY,
      cents INTEGER NOT NULL CHECK (cents >= 0)
    );
    INSERT INTO internal_os.balances (id, cents) VALUES (1, 10000);
  `);

  const executor = createPgliteExecutor(db);
  const uow = resolveUnitOfWork(executor);

  // 1. Rollback test: fail after first UPDATE + AuditLog
  await assert.rejects(() =>
    uow.execute(async (tx) => {
      await tx.query(`UPDATE internal_os.balances SET cents = cents - 4000 WHERE id = 1`);
      await AuditLogService.record(tx, {
        actorUserId: 1,
        actorEmail: 'owner@yesode.com',
        entityType: 'balance',
        entityId: 1,
        action: 'debit',
        summary: { amountCents: 4000 },
      });
      throw new Error('Simulated failure before commit');
    }),
  );

  const afterFail = await executor.query<{ cents: number }>(
    `SELECT cents FROM internal_os.balances WHERE id = 1`,
  );
  const auditAfterFail = await AuditLogService.listRecent(executor);
  assert.equal(Number(afterFail[0].cents), 10000);
  assert.equal(auditAfterFail.length, 0);

  // 2. Concurrent transactions test: serialize cleanly without negative balance
  const results = await Promise.allSettled([
    uow.execute(async (tx) => {
      const rows = await tx.query<{ cents: number }>(
        `SELECT cents FROM internal_os.balances WHERE id = 1 FOR UPDATE`,
      );
      if (Number(rows[0].cents) < 7000) throw new Error('Insufficient balance');
      await tx.query(`UPDATE internal_os.balances SET cents = cents - 7000 WHERE id = 1`);
      await AuditLogService.record(tx, {
        entityType: 'balance',
        entityId: 1,
        action: 'debit',
        summary: { amountCents: 7000 },
      });
      return 'tx1_ok';
    }),
    uow.execute(async (tx) => {
      const rows = await tx.query<{ cents: number }>(
        `SELECT cents FROM internal_os.balances WHERE id = 1 FOR UPDATE`,
      );
      if (Number(rows[0].cents) < 7000) throw new Error('Insufficient balance');
      await tx.query(`UPDATE internal_os.balances SET cents = cents - 7000 WHERE id = 1`);
      return 'tx2_ok';
    }),
  ]);

  assert.equal(results[0].status, 'fulfilled');
  assert.equal(results[1].status, 'rejected');

  const finalRows = await executor.query<{ cents: number }>(
    `SELECT cents FROM internal_os.balances WHERE id = 1`,
  );
  const finalAudit = await AuditLogService.listRecent(executor);
  assert.equal(Number(finalRows[0].cents), 3000);
  assert.equal(finalAudit.length, 1);

  await db.close();
});
