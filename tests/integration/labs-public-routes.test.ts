import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import {
  LABS_BASE_URL, LABS_PUBLIC_SLUGS, MEDIA_SEARCH_PAGES, MEDIA_SEARCH_SLUGS,
  getLabsAlternates, getLabsPath,
} from '../../apps/labs/src/catalog/LabsPublicRoutes.ts';

test('public Labs routes are unique and use English slugs', () => {
  assert.equal(new Set(LABS_PUBLIC_SLUGS).size, LABS_PUBLIC_SLUGS.length);
  for (const slug of LABS_PUBLIC_SLUGS) {
    assert.match(slug, /^(?:[a-z]+(?:-[a-z]+)*)?$/);
    const path = getLabsPath('pt', slug);
    assert.equal(path, slug ? '/pt/' + slug : '/pt');
    const alternates = getLabsAlternates(slug);
    assert.equal(alternates.length, 5);
    for (const lang of ['pt', 'en', 'es'] as const) {
      assert.equal(alternates.find((item) => item.hreflang === lang)?.href, LABS_BASE_URL + getLabsPath(lang, slug));
    }
  }
});

test('platform landing pages have distinct localized search content', () => {
  const titles = new Set<string>();
  for (const slug of MEDIA_SEARCH_SLUGS) {
    const page = MEDIA_SEARCH_PAGES[slug];
    assert.ok(slug.startsWith(page.platform));
    for (const lang of ['pt', 'en', 'es'] as const) {
      const copy = page.content[lang];
      for (const value of Object.values(copy)) assert.ok(value.trim().length > 0);
      assert.ok(!titles.has(copy.title));
      titles.add(copy.title);
    }
  }
});

test('hosting rewrites explicitly cover every published tool', () => {
  const config = JSON.parse(readFileSync(new URL('../../apps/labs/vercel.json', import.meta.url), 'utf8'));
  const toolRewrite = config.rewrites.find((entry: { source: string }) => entry.source.includes(':tool('));
  assert.ok(toolRewrite);
  const allowedSlugs = toolRewrite.source.match(/:tool\(([^)]+)\)/)?.[1].split('|');
  assert.deepEqual(new Set(allowedSlugs), new Set(LABS_PUBLIC_SLUGS.filter(Boolean)));
});
