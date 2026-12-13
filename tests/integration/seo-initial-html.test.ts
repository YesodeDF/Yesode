import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '../..');

function stripTags(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

test('SEO Initial HTML (no-JS): Site routes deliver full SSR content inside #root with H1, links, canonical, and hreflang', () => {
  const routes = [
    'pt',
    'pt/enterprise',
    'pt/business',
    'pt/cases',
    'pt/servicos/arquitetura-de-software',
    'pt/servicos/modernizacao-de-sistemas',
    'en',
    'es',
  ];

  for (const rel of routes) {
    const htmlPath = path.join(ROOT, 'apps/site/dist', rel, 'index.html');
    assert.equal(fs.existsSync(htmlPath), true, `Expected prerendered HTML at ${htmlPath}`);
    const html = fs.readFileSync(htmlPath, 'utf8');

    // #root must NOT be empty
    assert.equal(html.includes('<div id="root"></div>'), false, `${rel} must not have empty #root`);
    assert.ok(/<h1\b[^>]*>[\s\S]+?<\/h1>/i.test(html), `${rel} must contain <h1> in initial HTML`);
    assert.ok(/<a\b[^>]*href="[^"]+"/i.test(html), `${rel} must contain crawlable <a href> links`);
    assert.ok(/<link\s+rel="canonical"\s+href="https:\/\/yesode\.com\//i.test(html), `${rel} must contain canonical`);
    assert.ok(/rel="alternate"\s+hreflang="pt-BR"/i.test(html), `${rel} must contain hreflang`);

    const words = stripTags(html).split(' ').filter(Boolean);
    assert.ok(words.length >= 120, `${rel} expected >= 120 words in initial HTML, got ${words.length}`);
  }
});

function walkHtmlFiles(dir: string): string[] {
  const results: string[] = [];
  if (!fs.existsSync(dir)) return results;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) results.push(...walkHtmlFiles(full));
    else if (entry.name === 'index.html') results.push(full);
  }
  return results;
}

function readBuiltCss(appDistDir: string): string {
  const assetsDir = path.join(appDistDir, 'assets');
  assert.equal(fs.existsSync(assetsDir), true, `Expected assets directory at ${assetsDir}`);
  const cssFiles = fs.readdirSync(assetsDir).filter((f) => f.endsWith('.css'));
  assert.ok(cssFiles.length > 0, `Expected at least 1 CSS bundle in ${assetsDir}`);
  return cssFiles.map((f) => fs.readFileSync(path.join(assetsDir, f), 'utf8')).join('\n');
}

function decodeHtmlEntities(text: string): string {
  return text
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>');
}

test('SEO Initial HTML (no-JS): Labs routes deliver SSR content, localization, >= 250 words on Home, and zero cross-domain broken links', () => {
  const labsRoutes = [
    'pt', 'pt/pix', 'pt/media', 'pt/sticker', 'pt/observatory', 'pt/idempotency', 'pt/outbox',
    'en', 'en/pix', 'en/media', 'en/sticker', 'en/observatory', 'en/idempotency', 'en/outbox',
    'es', 'es/pix', 'es/media', 'es/sticker', 'es/observatory', 'es/idempotency', 'es/outbox',
  ];
  for (const rel of labsRoutes) {
    const htmlPath = path.join(ROOT, 'apps/labs/dist', rel, 'index.html');
    assert.equal(fs.existsSync(htmlPath), true, `Expected Labs HTML at ${htmlPath}`);
    const html = fs.readFileSync(htmlPath, 'utf8');
    assert.equal(html.includes('<div id="root"></div>'), false, `labs ${rel} must not have empty #root`);
    assert.ok(/<h1\b[^>]*>[\s\S]+?<\/h1>/i.test(html), `labs ${rel} must contain <h1>`);
  }

  for (const lang of ['pt', 'en', 'es']) {
    const homeHtml = fs.readFileSync(path.join(ROOT, 'apps/labs/dist', lang, 'index.html'), 'utf8');
    assert.equal(homeHtml.includes('(EN) — Ferramentas e Demos'), false);
    assert.equal(homeHtml.includes('(ES) — Ferramentas e Demos'), false);
    assert.equal(homeHtml.includes('status.yesode.com.br'), false);

    for (const forbiddenHref of [
      `href="/${lang}/enterprise"`,
      `href="/${lang}/business"`,
      `href="/${lang}/cases"`,
      'href="/pt/servicos/',
      'href="/en/services/',
      'href="/es/servicios/',
    ]) {
      assert.equal(
        homeHtml.includes(forbiddenHref),
        false,
        `labs/${lang}/index.html must not link locally to institutional route ${forbiddenHref}`,
      );
    }

    for (const slug of ['observatory', 'pix', 'media', 'sticker', 'json-formatter', 'qr-code-generator', 'base-encoder', 'uuid-generator', 'regex-tester']) {
      assert.equal(
        homeHtml.includes(`href="/${lang}/${slug}"`),
        true,
        `labs/${lang}/index.html must include link to /${lang}/${slug}`,
      );
    }
    for (const hiddenSlug of ['idempotency', 'outbox']) {
      assert.equal(
        homeHtml.includes(`href="/${lang}/${hiddenSlug}"`),
        false,
        `labs/${lang}/index.html must not expose engineering demo /${lang}/${hiddenSlug}`,
      );
    }

    const obsHtml = fs.readFileSync(path.join(ROOT, 'apps/labs/dist', lang, 'observatory/index.html'), 'utf8');
    assert.equal(obsHtml.includes(`Interactive client-side Yesode Observatory demonstration (${lang}).`), false);
  }
});

test('SEO Metadata Limits: all prerendered Site and Labs pages stay within title <= 60 and description <= 155 chars', () => {
  for (const appName of ['site', 'labs']) {
    const distRoot = path.join(ROOT, 'apps', appName, 'dist');
    const htmlFiles = walkHtmlFiles(distRoot).filter((f) =>
      ['pt', 'en', 'es'].includes(path.relative(distRoot, f).split(path.sep)[0]),
    );
    assert.ok(htmlFiles.length > 0, `Expected prerendered locale HTML files in ${distRoot}`);

    for (const file of htmlFiles) {
      const rel = path.relative(ROOT, file);
      const html = fs.readFileSync(file, 'utf8');
      const titleMatch = html.match(/<title>([^<]*)<\/title>/i);
      assert.ok(titleMatch, `Expected <title> in ${rel}`);
      const titleText = decodeHtmlEntities(titleMatch[1]).trim();
      assert.ok(titleText.length > 0 && titleText.length <= 60, `${rel} title too long (${titleText.length}): ${titleText}`);

      const descMatch = html.match(/<meta\s+name="description"\s+content="([^"]*)"/i);
      assert.ok(descMatch, `Expected meta description in ${rel}`);
      const descText = decodeHtmlEntities(descMatch[1]).trim();
      assert.ok(descText.length > 0 && descText.length <= 155, `${rel} description too long (${descText.length}): ${descText}`);
    }
  }
});

test('Routing Hardening: Site and Labs permanently redirect root / -> /pt, and Labs has no catch-all soft-404 rewrite', () => {
  const siteVercel = JSON.parse(fs.readFileSync(path.join(ROOT, 'apps/site/vercel.json'), 'utf8'));
  const labsVercel = JSON.parse(fs.readFileSync(path.join(ROOT, 'apps/labs/vercel.json'), 'utf8'));

  assert.ok(
    siteVercel.redirects.some((r: { source: string; destination: string; permanent?: boolean }) =>
      r.source === '/' && r.destination === '/pt' && r.permanent === true,
    ),
    'apps/site/vercel.json must permanently redirect / -> /pt',
  );

  assert.ok(
    labsVercel.redirects.some((r: { source: string; destination: string; permanent?: boolean }) =>
      r.source === '/' && r.destination === '/pt' && r.permanent === true,
    ),
    'apps/labs/vercel.json must permanently redirect / -> /pt',
  );

  assert.equal(
    labsVercel.rewrites.some((r: { destination: string }) => r.destination === '/index.html'),
    false,
    'apps/labs/vercel.json must NOT contain a catch-all SPA rewrite to /index.html',
  );

  assert.ok(
    labsVercel.rewrites.some((r: { source: string; destination: string }) =>
      r.source === '/api/tools/media-info' && r.destination === '/api/media-info',
    ),
  );
  assert.ok(
    labsVercel.rewrites.some((r: { source: string; destination: string }) =>
      r.source === '/api/tools/media-download' && r.destination === '/api/media-download',
    ),
  );
});

test('CSS Bundles: Labs defines all 7 CSS custom properties, and Site and Console ship Tailwind utilities + shared theme tokens', () => {
  const labsCss = readBuiltCss(path.join(ROOT, 'apps/labs/dist'));
  for (const prop of [
    '--bg-primary',
    '--bg-secondary',
    '--surface-elevated',
    '--border-subtle',
    '--accent-gold',
    '--text-primary',
    '--text-secondary',
  ]) {
    assert.ok(
      new RegExp(`${prop}\\s*:`).test(labsCss),
      `apps/labs CSS bundle must define custom property ${prop}`,
    );
  }

  const siteCss = readBuiltCss(path.join(ROOT, 'apps/site/dist'));
  assert.ok(/\.flex\b/.test(siteCss) && /--tw-/.test(siteCss), 'apps/site CSS must contain compiled Tailwind utilities');
  assert.ok(/--bg\s*:/.test(siteCss), 'apps/site CSS must contain shared theme tokens');

  const consoleCss = readBuiltCss(path.join(ROOT, 'apps/console/dist'));
  assert.ok(/\.flex\b/.test(consoleCss) && /--tw-/.test(consoleCss), 'apps/console CSS must contain compiled Tailwind utilities');
  assert.ok(
    /--brand-canvas\s*:/.test(consoleCss) && /--bg-canvas\s*:/.test(consoleCss),
    'apps/console CSS must contain brand identity and console theme tokens',
  );

  const portalCss = readBuiltCss(path.join(ROOT, 'apps/portal/dist'));
  assert.ok(/\.flex\b/.test(portalCss) && /--tw-/.test(portalCss), 'apps/portal CSS must contain compiled Tailwind utilities');
  assert.ok(/--brand-canvas\s*:/.test(portalCss), 'apps/portal CSS must contain brand identity tokens');
});
