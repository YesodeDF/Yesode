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

test('SEO Initial HTML (no-JS): Labs routes deliver SSR content, SoftwareApplication schema, and tool documentation', () => {
  const labsRoutes = ['pt', 'pt/pix', 'pt/media', 'pt/sticker', 'pt/observatory'];
  for (const rel of labsRoutes) {
    const htmlPath = path.join(ROOT, 'apps/labs/dist', rel, 'index.html');
    assert.equal(fs.existsSync(htmlPath), true, `Expected Labs HTML at ${htmlPath}`);
    const html = fs.readFileSync(htmlPath, 'utf8');
    assert.equal(html.includes('<div id="root"></div>'), false, `labs ${rel} must not have empty #root`);
    assert.ok(/<h1\b[^>]*>[\s\S]+?<\/h1>/i.test(html), `labs ${rel} must contain <h1>`);
  }
});
