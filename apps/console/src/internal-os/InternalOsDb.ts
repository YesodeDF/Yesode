import { neon } from '@neondatabase/serverless';
import { resolveNeonDatabaseUrl } from '../observatory/application/ObservatoryContainer.ts';
import {
  NeonPoolUnitOfWork,
  type SqlExecutor,
  type SqlRow,
  type TransactionalSqlRunner,
  type UnitOfWork,
  resolveUnitOfWork,
} from '../platform/persistence/UnitOfWork.ts';

export type { SqlExecutor, SqlRow, TransactionalSqlRunner, UnitOfWork };
export { resolveUnitOfWork };

export type InternalSqlRunner = TransactionalSqlRunner;

export interface PaginatedResult<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

export function createNeonSqlRunner(): InternalSqlRunner {
  const url = resolveNeonDatabaseUrl();
  if (!url) {
    throw new Error('Neon database connection not found.');
  }
  const client = neon(url);
  const poolUow = new NeonPoolUnitOfWork(url);
  return {
    async query<T extends SqlRow = SqlRow>(sqlText: string, params: unknown[] = []): Promise<T[]> {
      const result = await client.query(sqlText, params);
      return Array.isArray(result) ? (result as T[]) : [];
    },
    executeTransaction<T>(work: (tx: SqlExecutor) => Promise<T>): Promise<T> {
      return poolUow.execute(work);
    },
  };
}

export function normalizePagination(
  rawPage?: unknown,
  rawPageSize?: unknown,
  maxPageSize = 100,
): { page: number; pageSize: number; offset: number } {
  const page = Math.max(1, Number.parseInt(String(rawPage || '1'), 10) || 1);
  const pageSize = Math.min(
    maxPageSize,
    Math.max(1, Number.parseInt(String(rawPageSize || '25'), 10) || 25),
  );
  return { page, pageSize, offset: (page - 1) * pageSize };
}
