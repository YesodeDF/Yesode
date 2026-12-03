import dotenv from 'dotenv';
import readline from 'node:readline/promises';
import { stdin as input, stdout as output } from 'node:process';
import { resolveNeonDatabaseUrl } from '../apps/console/src/observatory/application/ObservatoryContainer.ts';
import { ensureObservatorySchema } from '../apps/console/src/observatory/infrastructure/db/ObservatorySchemaBootstrap.ts';
import { NeonHttpPostgresAdapter } from '../apps/console/src/observatory/infrastructure/db/NeonHttpPostgresAdapter.ts';
import { PasswordHasher } from '../apps/console/src/observatory/infrastructure/security/PasswordHasher.ts';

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

async function promptMaskedPassword(question: string): Promise<string> {
  const arg = process.argv.find((a) => a.startsWith('--password='));
  if (arg) return arg.slice('--password='.length);

  if (!input.isTTY) {
    return promptFlagOrAsk('password', question);
  }

  output.write(question);
  return new Promise((resolve) => {
    const chars: string[] = [];
    const wasRaw = input.isRaw;
    input.setRawMode(true);
    input.resume();
    input.setEncoding('utf8');

    const onData = (chunk: string) => {
      for (const ch of chunk) {
        if (ch === '\r' || ch === '\n') {
          input.removeListener('data', onData);
          input.setRawMode(Boolean(wasRaw));
          input.pause();
          output.write('\n');
          resolve(chars.join(''));
          return;
        }
        if (ch === '\u0003') {
          input.setRawMode(Boolean(wasRaw));
          output.write('\n');
          process.exit(130);
        }
        if (ch === '\u007f' || ch === '\b') {
          if (chars.length > 0) {
            chars.pop();
            output.write('\b \b');
          }
          continue;
        }
        chars.push(ch);
        output.write('*');
      }
    };

    input.on('data', onData);
  });
}

async function main() {
  const dbUrl = resolveNeonDatabaseUrl();
  if (!dbUrl) {
    throw new Error('DATABASE_URL (ou OBSERVATORY_DATABASE_URL) nÃ£o encontrada no ambiente.');
  }

  const emailRaw = await promptFlagOrAsk(
    'email',
    'E-mail do operador (ex.: filipe.nogueira@yesode.com ou davi.ribeiro@yesode.com): '
  );
  const email = emailRaw.toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error('E-mail invÃ¡lido.');
  }

  const envPass = process.env.NEW_ADMIN_PASSWORD || '';
  const plainPassword =
    envPass || (await promptMaskedPassword(`Nova senha para ${email} (mÃ­n. 10 chars): `));

  const strength = PasswordHasher.validatePasswordStrength(plainPassword);
  if (!strength.ok) {
    throw new Error(strength.error || 'Senha invÃ¡lida.');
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
