import { defineConfig } from '@playwright/test';

const sizes = [[320, 568], [360, 800], [390, 844], [430, 932], [768, 1024], [1024, 768], [1440, 900]];
const chromium = process.env.MAIL_UX_CHROMIUM_PATH;
export default defineConfig({
  testDir: './tests/e2e',
  testMatch: 'mail-ux.spec.ts',
  timeout: 30_000,
  workers: 2,
  outputDir: process.env.MAIL_UX_OUTPUT_DIR || 'test-results/mail-ux',
  use: { baseURL: 'http://127.0.0.1:5177', screenshot: 'only-on-failure' },
  webServer: {
    command: 'pnpm --filter @yesode/mail dev',
    url: 'http://127.0.0.1:5177/',
    reuseExistingServer: !process.env.CI,
  },
  projects: [
    ...sizes.map(([width, height]) => ({
      name: `chromium-${width}`,
      use: {
        browserName: 'chromium' as const,
        launchOptions: chromium ? { executablePath: chromium } : undefined,
        viewport: { width, height },
        hasTouch: width < 768,
        isMobile: width < 768,
      },
    })),
    ...(process.env.MAIL_UX_WEBKIT === '1' ? [{
      name: 'webkit-mobile', use: { browserName: 'webkit' as const, viewport: { width:390, height:844 }, hasTouch:true, isMobile:true },
    }] : []),
    ...(process.env.MAIL_UX_FIREFOX === '1' ? [{
      name: 'firefox-desktop', use: { browserName:'firefox' as const, viewport:{ width:1440, height:900 } },
    }] : []),
  ],
});
