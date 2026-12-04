import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import type { IncomingMessage } from 'node:http';
import { PGlite } from '@electric-sql/pglite';
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { AdminHostGuard } from '../../apps/console/src/security/AdminHostGuard.ts';
import adminHandler from '../../apps/console/src/observatory/infrastructure/http/adminHandler.ts';
import { TotpService } from '../../apps/console/src/observatory/infrastructure/security/TotpService.ts';

const ROOT = process.cwd();

test('Security Pilar 1: AdminLoginPage uses uncontrolled passwordRef without value={password}', () => {
  const src = fs.readFileSync(
    path.join(ROOT, 'apps/console/src/observatory/presentation/AdminLoginPage.tsx'),
    'utf8',
  );
  assert.ok(src.includes('passwordRef = useRef<HTMLInputElement>(null)'));
  assert.equal(/value=\{password\}/.test(src), false);
});

test('Security Pilar 2: all 3 apps enforce strict CSP without script-src unsafe-inline and include COOP/CORP', () => {
  for (const app of ['site', 'labs', 'console']) {
    const html = fs.readFileSync(path.join(ROOT, `apps/${app}/index.html`), 'utf8');
    assert.ok(html.includes('<script src="/theme-init.js"></script>'), `${app}/index.html must load external theme-init.js`);
    assert.ok(
      fs.existsSync(path.join(ROOT, `apps/${app}/public/theme-init.js`)),
      `${app}/public/theme-init.js must exist`,
    );

    const vercelCfg = JSON.parse(
      fs.readFileSync(path.join(ROOT, `apps/${app}/vercel.json`), 'utf8'),
    ) as {
      headers: Array<{ source: string; headers: Array<{ key: string; value: string }> }>;
    };
    const rootHeaders = vercelCfg.headers.find((h) => h.source === '/(.*)')?.headers || [];
    const headerMap = new Map(rootHeaders.map((h) => [h.key, h.value]));

    assert.equal(headerMap.get('Cross-Origin-Opener-Policy'), 'same-origin');
    assert.equal(headerMap.get('Cross-Origin-Resource-Policy'), 'same-origin');
    assert.equal(headerMap.get('X-Permitted-Cross-Domain-Policies'), 'none');

    const csp = headerMap.get('Content-Security-Policy') || '';
    const scriptSrc = csp.split(';').find((d) => d.trim().startsWith('script-src')) || '';
    assert.equal(scriptSrc.includes("'unsafe-inline'"), false, `${app} script-src must not include unsafe-inline`);
    assert.ok(csp.includes("object-src 'none'"));
    assert.ok(csp.includes('upgrade-insecure-requests'));
  }
});

test('Security Pilar 3: AdminHostGuard.isCsrfSafe and adminHandler block cross-site POST requests', async () => {
  assert.equal(
    AdminHostGuard.isCsrfSafe({
      method: 'POST',
      headers: { host: 'console.yesode.com', 'sec-fetch-site': 'cross-site' },
    } as unknown as IncomingMessage),
    false,
  );

  assert.equal(
    AdminHostGuard.isCsrfSafe({
      method: 'POST',
      headers: { host: 'console.yesode.com', origin: 'https://evil.example.com' },
    } as unknown as IncomingMessage),
    false,
  );

  let statusCode = 0;
  const res = {
    setHeader: () => res,
    status(code: number) {
      statusCode = code;
      return res;
    },
    json() {
      return res;
    },
  } as unknown as VercelResponse;

  await adminHandler(
    {
      method: 'POST',
      headers: {
        host: 'console.yesode.com',
        origin: 'https://console.yesode.com',
        'sec-fetch-site': 'cross-site',
      },
      query: { action: 'login' },
      body: {},
    } as unknown as VercelRequest,
    res,
  );
  assert.equal(statusCode, 403);
});

test('Security Pilar 4: TotpService verifies RFC 6238 codes and encrypts/decrypts secrets via AES-256-GCM', () => {
  const prevSecret = process.env.OBSERVATORY_SESSION_SECRET;
  process.env.OBSERVATORY_SESSION_SECRET = 'test-totp-secret-material-123456';
  try {
    const secret = TotpService.generateSecret();
    assert.ok(secret.length >= 16);

    const nowMs = 1_700_000_000_000;
    const counter = Math.floor(nowMs / 1000 / 30);
    const code = TotpService.generateCodeForCounter(secret, counter);
    assert.match(code, /^\d{6}$/);

    assert.equal(TotpService.verifyCode(secret, code, 1, nowMs), true);
    assert.equal(TotpService.verifyCode(secret, '000000', 0, nowMs + 120_000), false);

    const encrypted = TotpService.encryptSecret(secret);
    assert.notEqual(encrypted, secret);
    assert.equal(TotpService.decryptSecret(encrypted), secret);
  } finally {
    if (prevSecret === undefined) delete process.env.OBSERVATORY_SESSION_SECRET;
    else process.env.OBSERVATORY_SESSION_SECRET = prevSecret;
  }
});

test('Security Pilar 4 (DB): migration 006 adds totp columns idempotently on Postgres', async () => {
  const db = new PGlite();
  try {
    const sql001 = fs.readFileSync(
      path.join(ROOT, 'apps/console/database/migrations/001_observatory_init.sql'),
      'utf8',
    );
    const sql002 = fs.readFileSync(
      path.join(ROOT, 'apps/console/database/migrations/002_observatory_admin_users.sql'),
      'utf8',
    );
    const sql003 = fs.readFileSync(
      path.join(ROOT, 'apps/console/database/migrations/003_observatory_multi_admin.sql'),
      'utf8',
    );
    const sql006 = fs.readFileSync(
      path.join(ROOT, 'apps/console/database/migrations/006_observatory_admin_totp.sql'),
      'utf8',
    );
    await db.exec(sql001);
    await db.exec(sql002);
    await db.exec(sql003);
    await db.exec(sql006);
    await db.exec(sql006);

    const cols = await db.query<{ column_name: string }>(
      `SELECT column_name FROM information_schema.columns
       WHERE table_schema = 'public' AND table_name = 'observatory_admin_users'
         AND column_name IN ('totp_secret_encrypted', 'totp_enabled')
       ORDER BY column_name`,
    );
    assert.deepEqual(
      cols.rows.map((r) => r.column_name),
      ['totp_enabled', 'totp_secret_encrypted'],
    );
  } finally {
    await db.close();
  }
});
