import dotenv from 'dotenv';
import { resolveNeonDatabaseUrl } from '../apps/console/src/observatory/application/ObservatoryContainer.ts';
import { NeonHttpPostgresAdapter } from '../apps/console/src/observatory/infrastructure/db/NeonHttpPostgresAdapter.ts';
import { AuthorizationGuard } from '../apps/console/src/security/AuthorizationGuard.ts';

dotenv.config();

function getArg(name: string): string {
  const prefix = `--${name}=`;
  const match = process.argv.find((a) => a.startsWith(prefix));
  return match ? match.slice(prefix.length).trim() : '';
}

async function main(): Promise<void> {
  const email = getArg('email').toLowerCase();
  if (!email) {
    throw new Error('Uso: pnpm run admin:bootstrap-owner -- --email=admin@yesode.com');
  }

  const dbUrl = resolveNeonDatabaseUrl();
  if (!dbUrl) {
    throw new Error('DATABASE_URL (ou OBSERVATORY_DATABASE_URL) não encontrada no ambiente.');
  }

  const sql = new NeonHttpPostgresAdapter(dbUrl);
  const rows = await sql.query(
    `SELECT id, email, is_active FROM public.observatory_admin_users WHERE LOWER(email) = $1 LIMIT 1`,
    [email]
  );

  const admin = rows[0];
  if (!admin) {
    throw new Error(`Administrador não encontrado para ${email}.`);
  }
  if (!admin.is_active) {
    throw new Error(`Administrador ${email} está inativo.`);
  }

  const result = await AuthorizationGuard.bootstrapOwner(sql, Number(admin.id));
  console.log(`[admin:bootstrap-owner] ${email}: ${result.reason} (granted=${result.granted})`);
}

main().catch((err) => {
  console.error('[admin:bootstrap-owner] Failed:', err instanceof Error ? err.message : err);
  process.exit(1);
});
