import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { expect, test, type Page } from '@playwright/test';

const RUN_E2E = process.env.YESODE_DEV_E2E === '1';
const PORT = process.env.YESODE_DEV_HTTPS_PORT || '8443';
const SUFFIX = PORT === '443' ? '' : `:${PORT}`;
const MAIL_ORIGIN = `https://mail.yesode.test${SUFFIX}`;
const INBOX_ORIGIN = `https://inbox.yesode.test${SUFFIX}`;
const REPO_ROOT = path.resolve(process.cwd());
const DEV_BRIDGE = path.join(REPO_ROOT, 'scripts', 'dev-vm', 'Yesode-Dev.ps1');

interface InviteEntry {
  email: string;
  inviteUrl?: string;
}

interface IdentityRow {
  email: string;
  principalId: string;
  oauthSub: string;
  emailConfirmed: boolean;
  mfaEnabled: boolean;
  membershipActive: boolean;
}

function computeTotp(base32Secret: string, timeMs = Date.now()): string {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  const cleaned = base32Secret.toUpperCase().replace(/[^A-Z2-7]/g, '');
  let bits = '';
  for (const ch of cleaned) {
    bits += alphabet.indexOf(ch).toString(2).padStart(5, '0');
  }
  const bytes: number[] = [];
  for (let i = 0; i + 8 <= bits.length; i += 8) {
    bytes.push(parseInt(bits.slice(i, i + 8), 2));
  }
  const counter = Math.floor(timeMs / 1000 / 30);
  const counterBuf = Buffer.alloc(8);
  counterBuf.writeBigUInt64BE(BigInt(counter));
  const digest = crypto.createHmac('sha1', Buffer.from(bytes)).update(counterBuf).digest();
  const offset = digest[digest.length - 1] & 0x0f;
  const code = (digest.readUInt32BE(offset) & 0x7fffffff) % 1_000_000;
  return String(code).padStart(6, '0');
}

async function freshTotp(secret: string, used: Set<string>): Promise<string> {
  const candidate = computeTotp(secret);
  if (!used.has(candidate)) {
    used.add(candidate);
    return candidate;
  }
  const msRemaining = 30_000 - (Date.now() % 30_000) + 1_200;
  await new Promise((resolve) => setTimeout(resolve, msRemaining));
  const next = computeTotp(secret);
  used.add(next);
  return next;
}

function invokeDevBridge(args: string[]): string {
  return execFileSync(
    'powershell.exe',
    ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', DEV_BRIDGE, ...args],
    { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] },
  );
}

function loadInvites(): InviteEntry[] {
  invokeDevBridge(['-Action', 'Invites']);
  const invitesPath = path.join(process.env.LOCALAPPDATA || '', 'yesode-dev', 'invites.json');
  const raw = JSON.parse(fs.readFileSync(invitesPath, 'utf8')) as { invites: InviteEntry[] };
  return raw.invites;
}

function resolveIdentities(): IdentityRow[] {
  const raw = invokeDevBridge(['-Action', 'Identities']);
  const jsonStart = raw.indexOf('{');
  const jsonEnd = raw.lastIndexOf('}');
  if (jsonStart < 0 || jsonEnd <= jsonStart) throw new Error('Could not parse Identities JSON output.');
  const parsed = JSON.parse(raw.slice(jsonStart, jsonEnd + 1)) as { identities: IdentityRow[] };
  return parsed.identities;
}

async function completeOnboarding(
  page: Page,
  inviteUrl: string,
  displayName: string,
  email: string,
  password: string,
): Promise<{ secret: string; usedCodes: Set<string> }> {
  const usedCodes = new Set<string>();

  await page.goto(inviteUrl);
  await page.fill('#invite-name', displayName);
  await page.fill('#invite-email', email);
  await page.fill('#invite-password', password);
  await page.fill('#invite-confirm', password);
  await page.click('button[type="submit"]');
  await expect(page.getByRole('status')).toBeVisible({ timeout: 15_000 });

  // Retrieve confirmation link from Dev Inbox (poll because page is static HTML; never exposes TOTP/passwords).
  const confirmLink = page
    .locator('article.card', { hasText: email })
    .getByRole('link', { name: /Confirmar e-mail no Identity/i })
    .first();
  await expect.poll(async () => {
    await page.goto(INBOX_ORIGIN);
    return await confirmLink.isVisible().catch(() => false);
  }, { timeout: 35_000, intervals: [1500] }).toBe(true);
  await confirmLink.click();

  await page.locator('#confirm-token').waitFor();
  await page.click('button[type="submit"]');

  // Enroll real TOTP through Identity account-ui (zero DB INSERT/UPDATE of TOTP).
  const secretEl = page.getByTestId('totp-secret');
  await secretEl.waitFor({ timeout: 15_000 });
  const secret = (await secretEl.textContent())?.trim() || '';
  expect(secret.length).toBeGreaterThanOrEqual(16);

  const firstCode = await freshTotp(secret, usedCodes);
  await page.fill('#onboarding-totp-code', firstCode);
  await page.click('button[type="submit"]');

  await page.getByTestId('recovery-codes').waitFor({ timeout: 15_000 });
  await expect(page.getByTestId('recovery-codes').locator('code')).toHaveCount(8);
  await page.check('input[type="checkbox"]');
  await page.getByRole('button', { name: /Concluir ativação|Finish setup/i }).click();
  await expect(page.getByRole('heading', { name: /Conta ativada|Account activated/i })).toBeVisible();

  return { secret, usedCodes };
}

async function loginToMail(
  page: Page,
  email: string,
  password: string,
  secret: string,
  usedCodes: Set<string>,
) {
  await page.goto(MAIL_ORIGIN);
  await page.getByRole('link', { name: /Entrar com Yesode Identity/i }).first().click();
  await page.waitForURL(/identity\.yesode\.test/);
  await page.fill('#login-email', email);
  await page.fill('#login-password', password);
  await page.click('button[type="submit"]');
  const code = await freshTotp(secret, usedCodes);
  await page.fill('#mfa-code', code);
  await page.click('button[type="submit"]');
  await page.waitForURL(new RegExp(`^${MAIL_ORIGIN.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`));
}

test.describe('Yesode Mail integrated real onboarding & mailbox E2E (empty DB -> full flow)', () => {
  test.skip(!RUN_E2E, 'Set YESODE_DEV_E2E=1 with yesode-dev stack running on yesode-ci-local-01.');
  test.setTimeout(240_000);

  test('empty DB -> invite -> confirm -> TOTP QR -> grant -> login -> draft/send/archive/trash/logout -> 3rd user denied', async ({ browser, viewport, isMobile, hasTouch }, testInfo) => {
    // 0. Start from a clean empty database with fresh single-use invitations.
    invokeDevBridge(['-Action', 'Reset']);
    const invites = loadInvites();
    const filipeInvite = invites.find((i) => i.email === 'filipe@yesode.test' && i.inviteUrl);
    const terceiroInvite = invites.find((i) => i.email === 'terceiro@yesode.test' && i.inviteUrl);
    expect(filipeInvite?.inviteUrl).toBeTruthy();
    expect(terceiroInvite?.inviteUrl).toBeTruthy();

    const filipePw = `YesodeFilipe!${crypto.randomBytes(8).toString('hex')}`;
    const terceiroPw = `YesodeThird!${crypto.randomBytes(8).toString('hex')}`;

    // 1. Onboard Filipe and 3rd user through the real Identity account-ui (no DB TOTP seeding).
    const filipeCtx = await browser.newContext({ viewport: viewport ?? undefined, isMobile, hasTouch });
    const filipePage = await filipeCtx.newPage();
    const filipeMfa = await completeOnboarding(
      filipePage,
      filipeInvite!.inviteUrl!,
      'Filipe Dev',
      'filipe@yesode.test',
      filipePw,
    );

    const thirdCtx = await browser.newContext({ viewport: viewport ?? undefined, isMobile, hasTouch });
    const thirdPage = await thirdCtx.newPage();
    const thirdMfa = await completeOnboarding(
      thirdPage,
      terceiroInvite!.inviteUrl!,
      'Terceiro Sem Grant',
      'terceiro@yesode.test',
      terceiroPw,
    );

    // 2. Grant social@yesode.com ONLY to Filipe's real OAuth sub (authentication.users.Id).
    // Solves the circular dependency cleanly from an empty database while keeping 3rd user ungranted.
    const identities = resolveIdentities();
    const filipeIdentity = identities.find((i) => i.email.toLowerCase() === 'filipe@yesode.test');
    expect(filipeIdentity?.mfaEnabled).toBe(true);
    expect(filipeIdentity?.emailConfirmed).toBe(true);
    expect(filipeIdentity?.oauthSub).toBeTruthy();
    invokeDevBridge(['-Action', 'GrantDevMailbox', '-TargetSub', filipeIdentity!.oauthSub]);

    // 3. Filipe logs in via button click -> OAuth PKCE -> TOTP -> Welcome Modal + Consent + Tour.
    const evidenceDir = testInfo.outputPath('evidence');
    fs.mkdirSync(evidenceDir, { recursive: true });
    async function openFolders() {
      const toggle = filipePage.getByRole('button', { name: 'Abrir pastas' });
      if (await toggle.isVisible()) await toggle.click();
    }
    async function selectFolder(name: RegExp) {
      await openFolders();
      await filipePage.getByRole('navigation', { name: 'Pastas' }).getByRole('button', { name }).click();
    }
    await loginToMail(filipePage, 'filipe@yesode.test', filipePw, filipeMfa.secret, filipeMfa.usedCodes);
    const welcomeDialog = filipePage.getByRole('dialog', { name: /Bem-vindo ao Yesode Mail/i });
    await expect(welcomeDialog).toBeVisible({ timeout: 15_000 });
    await expect(welcomeDialog.getByRole('button', { name: /Iniciar tour/i })).toBeDisabled();
    await welcomeDialog.locator('input[type="checkbox"]').check();
    await expect(welcomeDialog.getByRole('button', { name: /Iniciar tour/i })).toBeEnabled();
    await filipePage.screenshot({ path: path.join(evidenceDir, 'mail-welcome-modal.png') });
    await welcomeDialog.getByRole('button', { name: /Iniciar tour/i }).click();
    const tourDialog = filipePage.getByRole('dialog', { name: /Tour guiado/i });
    await expect(tourDialog).toContainText(/Passo 1 de 5/i);
    await filipePage.screenshot({ path: path.join(evidenceDir, 'mail-guided-tour.png') });
    for (let step = 0; step < 4; step++) {
      await tourDialog.getByRole('button', { name: /Próximo/i }).click();
    }
    await tourDialog.getByRole('button', { name: /Concluir tour/i }).click();
    await expect(tourDialog).toBeHidden();
    await expect(filipePage.getByRole('button', { name: /Nova mensagem/i }).first()).toBeVisible({ timeout: 15_000 });
    await filipePage.screenshot({ path: path.join(evidenceDir, 'mail-authenticated.png') });

    // 4. Draft creation, persistence across reload, and editing.
    const draftSubject = `Rascunho E2E ${crypto.randomBytes(4).toString('hex')}`;
    const draftBody = 'Corpo do rascunho persistido via BFF real + Messaging PostgreSQL.';
    await filipePage.getByRole('button', { name: /Nova mensagem/i }).first().click();
    const dialog = filipePage.locator('dialog[open]');
    await dialog.locator('input[type="email"]').fill('destino@example.test');
    await dialog.locator('input:not([type="email"])').fill(draftSubject);
    await dialog.locator('textarea').fill(draftBody);
    const [saveRes] = await Promise.all([
      filipePage.waitForResponse((r) => r.url().includes('/api/mail/drafts/') && r.request().method() === 'PUT'),
      dialog.getByRole('button', { name: /Salvar rascunho/i }).click(),
    ]);
    expect(saveRes.ok()).toBe(true);
    await expect(dialog.getByText('Rascunho salvo.', { exact: true })).toBeVisible();
    await dialog.getByRole('button', { name: 'Fechar', exact: true }).click();

    await filipePage.reload();
    await expect(filipePage.getByRole('heading', { name: 'Entrada' })).toBeVisible();
    await selectFolder(/^Rascunhos$/i);
    const draftRow = filipePage.locator('.mail-list button.row', { hasText: draftSubject });
    await expect(draftRow).toBeVisible({ timeout: 10_000 });

    // 5. Simulated send from the saved draft + verify delivery in Dev Inbox.
    await draftRow.click();
    await filipePage.locator('dialog[open]').getByRole('button', { name: /^Enviar$/i }).click();
    await expect(filipePage.getByText('Mensagem enviada.', { exact: true })).toBeVisible({ timeout: 15_000 });

    await expect.poll(async () => {
      const resp = await filipePage.request.get(`${INBOX_ORIGIN}/api/messages`);
      if (!resp.ok()) return false;
      const data = (await resp.json()) as { items: Array<{ subject: string }> };
      return data.items.filter((m) => m.subject.includes(draftSubject)).length === 1;
    }, { timeout: 30_000 }).toBe(true);

    // 6. Open sent message (wait for the sent-folder API response before checking visibility),
    // archive it, verify in Archive, move to Trash, verify in Trash.
    const sentRow = filipePage.locator('.mail-list button.row', { hasText: draftSubject });
    await selectFolder(/^Enviados$/i);
    await expect.poll(async () => {
      if (await sentRow.isVisible()) return true;
      const refresh = filipePage.getByRole('button', { name: 'Atualizar', exact:true });
      if (await refresh.isEnabled()) await refresh.click();
      return false;
    }, { timeout: 30_000, intervals: [1000] }).toBe(true);
    const reader = filipePage.locator('main[aria-label="Leitura"]');
    await sentRow.click();
    await expect(filipePage.getByRole('heading', { name: draftSubject })).toBeVisible({ timeout: 10_000 });
    await filipePage.screenshot({ path: path.join(evidenceDir, 'mail-sent-reader.png') });
    await reader.getByRole('button', { name: /^Arquivar$/i }).click();
    await expect(filipePage.getByRole('status')).toContainText(/Arquivo/i);

    await selectFolder(/^Arquivo$/i);
    const archivedRow = filipePage.locator('.mail-list button.row', { hasText: draftSubject });
    await expect(archivedRow).toBeVisible({ timeout: 10_000 });
    await archivedRow.click();
    await reader.getByRole('button', { name: /^Mover para lixeira$/i }).click();
    await expect(filipePage.getByRole('status')).toContainText(/Lixeira/i);

    await selectFolder(/^Lixeira$/i);
    await expect(filipePage.locator('.mail-list button.row', { hasText: draftSubject })).toBeVisible({ timeout: 10_000 });
    await filipePage.screenshot({ path: path.join(evidenceDir, 'mail-trash.png') });

    // 7. Confirmed logout (revokes tokens via discovery /connect/revoke) and verify reload stays logged out.
    await openFolders();
    await filipePage.getByRole('button', { name: /^Sair \(/i }).click();
    await expect(filipePage.getByRole('link', { name: /Entrar com Yesode Identity/i }).first()).toBeVisible({ timeout: 10_000 });
    await filipePage.reload();
    await expect(filipePage.getByRole('link', { name: /Entrar com Yesode Identity/i }).first()).toBeVisible({ timeout: 10_000 });
    const deniedAfterLogout = await filipePage.request.get(`${MAIL_ORIGIN}/api/mail/messages?folder=inbox`);
    expect(deniedAfterLogout.status()).toBe(401);
    await filipeCtx.close();

    // 8. Third user with valid MFA & org membership but NO mailbox grant must be denied.
    await loginToMail(thirdPage, 'terceiro@yesode.test', terceiroPw, thirdMfa.secret, thirdMfa.usedCodes);
    await expect(thirdPage.getByRole('link', { name: /Entrar com Yesode Identity/i }).first()).toBeVisible({ timeout: 15_000 });
    await expect(thirdPage.getByText(draftSubject)).toHaveCount(0);
    await thirdPage.screenshot({ path: path.join(evidenceDir, 'mail-third-user-denied.png') });
    const thirdMailRes = await thirdPage.request.get(`${MAIL_ORIGIN}/api/mail/messages?folder=sent`);
    expect([401, 403]).toContain(thirdMailRes.status());
    await thirdCtx.close();
  });
});
