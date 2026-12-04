import { neon } from '@neondatabase/serverless';
import { resolveNeonDatabaseUrl } from '../observatory/application/ObservatoryContainer.ts';

export type SqlRow = Record<string, unknown>;

export interface InternalSqlRunner {
  query: (sql: string, params?: unknown[]) => Promise<SqlRow[]>;
}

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
  return {
    async query(sqlText: string, params: unknown[] = []): Promise<SqlRow[]> {
      const result = await client.query(sqlText, params);
      return Array.isArray(result) ? (result as SqlRow[]) : [];
    },
  };
}

export function normalizePagination(
  rawPage?: unknown,
  rawPageSize?: unknown,
  maxPageSize = 100
): { page: number; pageSize: number; offset: number } {
  const page = Math.max(1, Number.parseInt(String(rawPage || '1'), 10) || 1);
  const pageSize = Math.min(
    maxPageSize,
    Math.max(1, Number.parseInt(String(rawPageSize || '25'), 10) || 25)
  );
  return { page, pageSize, offset: (page - 1) * pageSize };
}
