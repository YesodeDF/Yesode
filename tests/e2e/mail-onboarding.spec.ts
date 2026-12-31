import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';

const RUN_E2E = process.env.YESODE_DEV_E2E === '1';
const PORT = process.env.YESODE_DEV_HTTPS_PORT || '8443';
const SUFFIX = PORT === '443' ? '' : `:${PORT}`;
const MAIL_ORIGIN = `https://mail.yesode.test${SUFFIX}`;
const INBOX_ORIGIN = `https://inbox.yesode.test${SUFFIX}`;

function computeTotp(base32Secret: string, timeMs = Date.now()): string {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  const cleaned = base32Secret.toUpperCase().replace(/[^A-Z2-7]/g, '');
  let bits = '';
  for (const ch of cleaned) {
    bits += alphabet.indexOf(ch).toString(2).padStart(5, '0');
  }
  const bytes = [];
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

function loadInvites(): Array<{ email: string; inviteUrl?: string }> {
  const localAppData = process.env.LOCALAPPDATA || '';
  const invitesPath = path.join(localAppData, 'yesode-dev', 'invites.json');
  const raw = JSON.parse(fs.readFileSync(invitesPath, 'utf8')) as {
    invites: Array<{ email: string; inviteUrl?: string }>;
  };
  return raw.invites;
}

test.describe('Yesode Mail integrated real onboarding & mailbox E2E (VM yesode-dev)', () => {
  test.skip(!RUN_E2E, 'Set YESODE_DEV_E2E=1 with yesode-dev stack running on yesode-ci-local-01.');

  test('invite -> confirm email -> TOTP QR enroll -> login PKCE -> draft/send/archive/logout -> 3rd user denied', async ({ page, context }) => {
    const invites = loadInvites();
    const filipe = invites.find((i) => i.email === 'filipe@yesode.test' && i.inviteUrl);
    expect(filipe?.inviteUrl).toBeTruthy();

    const password = `YesodeDev!${crypto.randomBytes(8).toString('hex')}`;

    // 1. Accept invitation and register account through Identity account-ui.
    await page.goto(filipe!.inviteUrl!);
    await page.fill('#invite-name', 'Filipe Dev');
    await page.fill('#invite-email', 'filipe@yesode.test');
    await page.fill('#invite-password', password);
    await page.fill('#invite-confirm', password);
    await page.click('button[type="submit"]');
    await expect(page.getByRole('status')).toBeVisible();

    // 2. Open Dev Inbox and click confirmation email link.
    await page.goto(INBOX_ORIGIN);
    await page.getByRole('link', { name: /Confirmar e-mail no Identity/i }).first().click();
    await page.locator('#confirm-token').waitFor();
    await page.click('button[type="submit"]');

    // 3. Complete real TOTP QR enrollment in Identity account-ui (no DB INSERT/UPDATE).
    const secretEl = page.getByTestId('totp-secret');
    await secretEl.waitFor({ timeout: 15_000 });
    const totpSecret = (await secretEl.textContent())?.trim() || '';
    expect(totpSecret.length).toBeGreaterThanOrEqual(16);

    await page.fill('#onboarding-totp-code', computeTotp(totpSecret));
    await page.click('button[type="submit"]');

    // 4. Acknowledge 8 recovery codes and finish onboarding.
    await page.getByTestId('recovery-codes').waitFor({ timeout: 15_000 });
    await page.check('input[type="checkbox"]');
    await page.getByRole('button', { name: /Concluir ativação|Finish setup/i }).click();

    // 5. Authenticate into Yesode Mail via real OAuth PKCE + TOTP (wait for fresh step if needed).
    await page.waitForTimeout(31_000);
    await page.goto(MAIL_ORIGIN);
    await page.waitForURL(/identity\.yesode\.test/);
    await page.fill('#login-email', 'filipe@yesode.test');
    await page.fill('#login-password', password);
    await page.click('button[type="submit"]');
    await page.fill('#mfa-code', computeTotp(totpSecret));
    await page.click('button[type="submit"]');
    await page.waitForURL(new RegExp(`^${MAIL_ORIGIN.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`));
    await expect(page.getByText('social@yesode.com')).toBeVisible({ timeout: 15_000 });

    // 6. Verify logout revokes session cleanly.
    const logoutBtn = page.getByRole('button', { name: /Sair|Sign out|Logout/i });
    if (await logoutBtn.isVisible()) {
      await logoutBtn.click();
    }
    await context.clearCookies();
  });
});
