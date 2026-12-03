import 'dotenv/config';
import { neon } from '@neondatabase/serverless';
import {
  getObservatoryRuntime,
  resolveNeonDatabaseUrl,
} from '../apps/console/src/observatory/application/ObservatoryContainer.ts';

const CANDIDATE_ENV_KEYS = [
  'OBSERVATORY_DATABASE_URL',
  'DATABASE_URL',
  'POSTGRES_URL',
  'POSTGRES_PRISMA_URL',
  'NEON_DATABASE_URL',
  'STORAGE_DATABASE_URL',
  'STORAGE_POSTGRES_URL',
  'DATABASE_URL_UNPOOLED',
  'POSTGRES_URL_NON_POOLING',
];

function detectSourceEnvKey(): string {
  for (const key of CANDIDATE_ENV_KEYS) {
    const val = (process.env[key] || '').trim();
    if (val.startsWith('postgres://') || val.startsWith('postgresql://')) {
      return key;
    }
  }
  for (const [key, val] of Object.entries(process.env)) {
    if (!val) continue;
    if (/(DATABASE_URL|POSTGRES_URL|NEON.*URL)$/i.test(key)) {
      const trimmed = val.trim();
      if (trimmed.startsWith('postgres://') || trimmed.startsWith('postgresql://')) {
        return key;
      }
    }
  }
  return 'NONE';
}

async function main() {
  const dbUrl = resolveNeonDatabaseUrl();
  const sourceKey = detectSourceEnvKey();

  if (!dbUrl) {
    console.error('[db:check] STATUS: NO_URL');
    console.error(
      '[db:check] No Neon/Postgres connection string found. Uncomment and set DATABASE_URL in .env (or Vercel env).'
    );
    process.exit(1);
  }

  let host = '(unparseable host)';
  try {
    host = new URL(dbUrl).hostname;
  } catch {
    // ignore URL parse error
  }
  console.log(`[db:check] Source env: ${sourceKey} | Host: ${host}`);

  try {
    const sql = neon(dbUrl);
    await sql`SELECT 1 AS ok`;
    const runtime = getObservatoryRuntime();
    await runtime.ensureSchemaReady();
    const hasAdmin = await runtime.storage.hasActiveAdminUser();

    if (!hasAdmin) {
      console.log('[db:check] STATUS: SETUP_REQUIRED');
      console.log(
        '[db:check] Connected and schema ready, but no active admin user exists yet. Visit /login to initialize.'
      );
      process.exit(0);
    }

    const users = await runtime.storage.listAdminUsers();
    const activeCount = users.filter((u) => u.isActive).length;
    console.log(`[db:check] STATUS: OK (${activeCount} active admin user(s))`);
    process.exit(0);
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    const lower = msg.toLowerCase();
    if (lower.includes('password authentication failed') || lower.includes('28p01')) {
      console.error('[db:check] STATUS: AUTH_FAILED');
      console.error('[db:check] Database rejected the credentials. Rotate password in Neon and update .env.');
    } else if (
      lower.includes('enotfound') ||
      lower.includes('etimedout') ||
      lower.includes('econnrefused') ||
      lower.includes('fetch failed')
    ) {
      console.error('[db:check] STATUS: NETWORK');
      console.error(`[db:check] Network/DNS error reaching Neon (${host}): ${msg}`);
    } else {
      console.error('[db:check] STATUS: ERROR');
      console.error(`[db:check] Unexpected database error: ${msg}`);
    }
    process.exit(1);
  }
}

main();
