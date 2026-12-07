import { chromium, type Browser } from '@playwright/test';
import { assertStaticUrlSafe } from '@yesode/seo-core';

export interface PlaywrightRenderResult {
  finalUrl: string;
  renderedHtml: string;
  blockedSubresources: string[];
}

export class PlaywrightRenderer {
  private browser: Browser | null = null;

  public async init(): Promise<void> {
    if (this.browser) return;
    const proxyServer = process.env.SEO_EGRESS_PROXY_URL?.trim();
    this.browser = await chromium.launch({
      headless: true,
      ...(proxyServer ? { proxy: { server: proxyServer } } : {}),
    });
  }

  public async renderPage(url: string, timeoutMs = 15_000): Promise<PlaywrightRenderResult> {
    await this.init();
    if (!this.browser) throw new Error('Playwright browser failed to initialize.');

    assertStaticUrlSafe(url);
    const blockedSubresources: string[] = [];
    const context = await this.browser.newContext({
      userAgent: 'YesodeSearchBot/1.0 (+https://yesode.com)',
      ignoreHTTPSErrors: false,
    });

    try {
      const page = await context.newPage();
      await page.route('**/*', (route) => {
        const reqUrl = route.request().url();
        if (reqUrl.startsWith('data:') || reqUrl.startsWith('blob:')) {
          return route.continue();
        }
        try {
          assertStaticUrlSafe(reqUrl);
          return route.continue();
        } catch {
          blockedSubresources.push(reqUrl);
          return route.abort('blockedbyclient');
        }
      });

      await page.goto(url, { waitUntil: 'networkidle', timeout: timeoutMs });
      const renderedHtml = await page.content();
      return {
        finalUrl: page.url(),
        renderedHtml,
        blockedSubresources,
      };
    } finally {
      await context.close();
    }
  }

  public async close(): Promise<void> {
    if (this.browser) {
      await this.browser.close();
      this.browser = null;
    }
  }
}
