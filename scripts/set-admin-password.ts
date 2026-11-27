import dotenv from 'dotenv';
import readline from 'node:readline/promises';
import { stdin as input, stdout as output } from 'node:process';
import { resolveNeonDatabaseUrl } from '../src/modules/observatory/application/ObservatoryContainer.ts';
import { ensureObservatorySchema } from '../src/modules/observatory/infrastructure/db/ObservatorySchemaBootstrap.ts';
import { NeonHttpPostgresAdapter } from '../src/modules/observatory/infrastructure/db/NeonHttpPostgresAdapter.ts';
import { PasswordHasher } from '../src/modules/observatory/infrastructure/security/PasswordHasher.ts';

dotenv.config();

async function promptFlagOrAsk(flag: string, question: string): Promise<string> {
  const arg = process.argv.find((a) => a.startsWith(`--${flag}=`));
  if (arg) return arg.slice(`--${flag}=`.length).trim();

  const rl = readline.createInterface({ input, output });
  try {
    const answer = await rl.question(question);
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

  const emailRaw = await promptFlagOrAsk(
    'email',
    'E-mail do operador (ex.: filipe.nogueira@yesode.com ou davi.ribeiro@yesode.com): '
  );
  const email = emailRaw.toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error('E-mail inválido.');
  }

  const envPass = (process.env.NEW_ADMIN_PASSWORD || '').trim();
  const plainPassword =
    envPass || (await promptFlagOrAsk('password', `Nova senha para ${email} (mín. 10 chars): `));

  const strength = PasswordHasher.validatePasswordStrength(plainPassword);
  if (!strength.ok) {
    throw new Error(strength.error || 'Senha inválida.');
  }

  await ensureObservatorySchema(dbUrl);
  const storage = new NeonHttpPostgresAdapter(dbUrl);
  const hash = PasswordHasher.hashPassword(plainPassword);

  const admin = await storage.upsertAdminPassword({
    username: email,
    email,
    passwordHash: hash,
  });

  console.log(
    `[Admin Password] Operador '${admin.email}' salvo no Neon Postgres (session_version=${admin.sessionVersion}).`
  );
}

main().catch((err) => {
  console.error('[Admin Password Error]:', err instanceof Error ? err.message : err);
  process.exit(1);
});
