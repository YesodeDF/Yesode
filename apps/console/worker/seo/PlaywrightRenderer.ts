import type { Browser } from '@playwright/test';
import {
  validateAndPinUrlTarget,
  type DnsResolverFn,
} from '@yesode/seo-core';

export interface PlaywrightRenderResult {
  finalUrl: string;
  renderedHtml: string;
  blockedSubresources: string[];
}

export interface PlaywrightRendererOptions {
  egressProxyUrl?: string;
  dnsResolver?: DnsResolverFn;
}

export function assertEgressProxyConfigured(explicitProxyUrl?: string): string {
  const proxyServer = (explicitProxyUrl ?? process.env.SEO_EGRESS_PROXY_URL ?? '').trim();
  if (!proxyServer) {
    throw new Error(
      'Playwright rendering requires SEO_EGRESS_PROXY_URL configured (fail-closed SSRF policy).',
    );
  }
  return proxyServer;
}

export class PlaywrightRenderer {
  private browser: Browser | null = null;
  private readonly options: PlaywrightRendererOptions;

  constructor(options: PlaywrightRendererOptions = {}) {
    this.options = options;
  }

  public async init(): Promise<void> {
    if (this.browser) return;
    const proxyServer = assertEgressProxyConfigured(this.options.egressProxyUrl);
    const { chromium } = await import('@playwright/test');
    this.browser = await chromium.launch({
      headless: true,
      proxy: { server: proxyServer },
    });
  }

  public async validateSubresourceUrl(reqUrl: string): Promise<void> {
    if (reqUrl.startsWith('data:') || reqUrl.startsWith('blob:')) return;
    await validateAndPinUrlTarget(reqUrl, this.options.dnsResolver);
  }

  public async renderPage(url: string, timeoutMs = 15_000): Promise<PlaywrightRenderResult> {
    await validateAndPinUrlTarget(url, this.options.dnsResolver);
    await this.init();
    if (!this.browser) throw new Error('Playwright browser failed to initialize.');

    const blockedSubresources: string[] = [];
    const context = await this.browser.newContext({
      userAgent: 'YesodeSearchBot/1.0 (+https://yesode.com)',
      ignoreHTTPSErrors: false,
    });

    try {
      const page = await context.newPage();
      await page.route('**/*', async (route) => {
        const reqUrl = route.request().url();
        try {
          await this.validateSubresourceUrl(reqUrl);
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
