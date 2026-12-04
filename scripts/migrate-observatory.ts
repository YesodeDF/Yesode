import fs from 'fs';
import path from 'path';
import dotenv from 'dotenv';
import { neon } from '@neondatabase/serverless';
import { resolveNeonDatabaseUrl } from '../apps/console/src/observatory/application/ObservatoryContainer.ts';

dotenv.config();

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
      if (trimmed) {
        statements.push(trimmed);
      }
      current = '';
    } else {
      current += char;
    }
  }

  const tail = current.trim();
  if (tail) {
    statements.push(tail);
  }
  return statements;
}

async function main(): Promise<void> {
  const databaseUrl = resolveNeonDatabaseUrl();
  if (!databaseUrl) {
    throw new Error('DATABASE_URL or OBSERVATORY_DATABASE_URL is not configured in environment.');
  }

  const sql = neon(databaseUrl);
  const migrationsDir = path.resolve(process.cwd(), 'database', 'migrations');
  const files = fs
    .readdirSync(migrationsDir)
    .filter((file) => file.endsWith('.sql'))
    .sort();

  for (const file of files) {
    const fullPath = path.join(migrationsDir, file);
    const content = fs.readFileSync(fullPath, 'utf8');
    const statements = splitSqlStatements(content);

    console.log(`[Observatory Migrate] Applying ${file} (${statements.length} statements)...`);
    for (const statement of statements) {
      await sql.query(statement);
    }
    console.log(`[Observatory Migrate] Applied ${file} successfully.`);
  }
}

main().catch((err) => {
  console.error('[Observatory Migrate] Failed:', err);
  process.exit(1);
});
