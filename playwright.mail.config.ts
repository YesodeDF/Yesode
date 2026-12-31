import { defineConfig } from '@playwright/test';

const port = process.env.YESODE_DEV_HTTPS_PORT || '8443';
const suffix = port === '443' ? '' : `:${port}`;
const baseURL = `https://mail.yesode.test${suffix}`;

export default defineConfig({
  testDir: './tests/e2e',
  testMatch: /mail-onboarding\.spec\.ts/,
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: 0,
  workers: 1,
  outputDir: 'test-results/mail-e2e',
  reporter: [['list'], ['html', { outputFolder: 'playwright-report/mail-e2e', open: 'never' }]],
  use: {
    baseURL,
    ignoreHTTPSErrors: false,
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
  },
  projects: [
    {
      name: 'mail-chrome',
      use: {
        channel: process.env.PW_CHANNEL || 'chrome',
        viewport: { width: 1280, height: 800 },
      },
    },
  ],
});
