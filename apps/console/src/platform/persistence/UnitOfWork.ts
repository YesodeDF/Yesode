import { Pool } from '@neondatabase/serverless';

export type SqlRow = Record<string, unknown>;

export interface SqlExecutor {
  query<T extends SqlRow = SqlRow>(sql: string, params?: unknown[]): Promise<T[]>;
}

export interface UnitOfWork {
  execute<T>(work: (tx: SqlExecutor) => Promise<T>): Promise<T>;
}

export interface TransactionalSqlRunner extends SqlExecutor {
  executeTransaction?<T>(work: (tx: SqlExecutor) => Promise<T>): Promise<T>;
}

export class NeonPoolUnitOfWork implements UnitOfWork {
  private readonly connectionString: string;
  private pool: Pool | null = null;

  constructor(connectionString: string) {
    this.connectionString = connectionString;
  }

  private getPool(): Pool {
    if (!this.pool) {
      this.pool = new Pool({ connectionString: this.connectionString });
    }
    return this.pool;
  }

  public async execute<T>(work: (tx: SqlExecutor) => Promise<T>): Promise<T> {
    const client = await this.getPool().connect();
    try {
      await client.query('BEGIN');
      const tx: SqlExecutor = {
        async query<R extends SqlRow = SqlRow>(sql: string, params: unknown[] = []): Promise<R[]> {
          const result = await client.query(sql, params);
          return Array.isArray(result.rows) ? (result.rows as R[]) : [];
        },
      };
      const value = await work(tx);
      await client.query('COMMIT');
      return value;
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {});
      throw err;
    } finally {
      client.release();
    }
  }
}

/**
 * Serializes transactions over a single-connection SqlExecutor (such as PGlite in tests).
 */
export class SqlTransactionUnitOfWork implements UnitOfWork {
  private readonly executor: SqlExecutor;
  private queue: Promise<void> = Promise.resolve();

  constructor(executor: SqlExecutor) {
    this.executor = executor;
  }

  public execute<T>(work: (tx: SqlExecutor) => Promise<T>): Promise<T> {
    const run = this.queue.then(async () => {
      await this.executor.query('BEGIN');
      try {
        const result = await work(this.executor);
        await this.executor.query('COMMIT');
        return result;
      } catch (err) {
        await this.executor.query('ROLLBACK').catch(() => {});
        throw err;
      }
    });
    this.queue = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  }
}

export function resolveUnitOfWork(sql: TransactionalSqlRunner): UnitOfWork {
  if (typeof sql.executeTransaction === 'function') {
    const fn = sql.executeTransaction.bind(sql);
    return {
      execute: <T>(work: (tx: SqlExecutor) => Promise<T>) => fn(work),
    };
  }
  return new SqlTransactionUnitOfWork(sql);
}
