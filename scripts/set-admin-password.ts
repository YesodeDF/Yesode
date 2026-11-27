import dotenv from 'dotenv';
import readline from 'node:readline/promises';
import { stdin as input, stdout as output } from 'node:process';
import { resolveNeonDatabaseUrl } from '../src/modules/observatory/application/ObservatoryContainer.ts';
import { ensureObservatorySchema } from '../src/modules/observatory/infrastructure/db/ObservatorySchemaBootstrap.ts';
import { NeonHttpPostgresAdapter } from '../src/modules/observatory/infrastructure/db/NeonHttpPostgresAdapter.ts';
import { PasswordHasher } from '../src/modules/observatory/infrastructure/security/PasswordHasher.ts';

dotenv.config();

async function promptPassword(): Promise<string> {
  const argPass = process.argv.find((a) => a.startsWith('--password='));
  if (argPass) {
    return argPass.slice('--password='.length).trim();
  }
  const envPass = (process.env.NEW_ADMIN_PASSWORD || '').trim();
  if (envPass) {
    return envPass;
  }

  const rl = readline.createInterface({ input, output });
  try {
    const answer = await rl.question('Digite a nova senha administrativa (mín. 10 chars): ');
    return answer.trim();
  } finally {
    rl.close();
  }
}

async function main() {
  const dbUrl = resolveNeonDatabaseUrl();
  if (!dbUrl) {
    throw new Error('DATABASE_URL (ou OBSERVATORY_DATABASE_URL) não encontrada no ambiente.');
  }

  const plainPassword = await promptPassword();
  const strength = PasswordHasher.validatePasswordStrength(plainPassword);
  if (!strength.ok) {
    throw new Error(strength.error || 'Senha inválida.');
  }

  const email = (
    process.env.OBSERVATORY_ALERT_TO || 'filipe.nogueira@yesode.com'
  )
    .split(',')[0]
    .trim();

  await ensureObservatorySchema(dbUrl);
  const storage = new NeonHttpPostgresAdapter(dbUrl);
  const hash = PasswordHasher.hashPassword(plainPassword);

  const admin = await storage.upsertAdminPassword({
    username: 'admin',
    email,
    passwordHash: hash,
  });

  console.log(
    `[Admin Password] Credencial '${admin.username}' (${admin.email}) atualizada no Neon Postgres (session_version=${admin.sessionVersion}).`
  );
}

main().catch((err) => {
  console.error('[Admin Password Error]:', err instanceof Error ? err.message : err);
  process.exit(1);
});
