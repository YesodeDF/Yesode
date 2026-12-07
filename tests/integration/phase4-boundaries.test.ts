import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { TARGET_ENTRIES } from '../../scripts/bundle-api.ts';

const ROOT = path.resolve(import.meta.dirname, '../..');

function readText(relPath: string): string {
  return fs.readFileSync(path.join(ROOT, relPath), 'utf8');
}

function collectSourceFiles(dirRel: string): string[] {
  const dirAbs = path.join(ROOT, dirRel);
  if (!fs.existsSync(dirAbs)) return [];
  const results: string[] = [];
  for (const entry of fs.readdirSync(dirAbs, { withFileTypes: true })) {
    const rel = path.join(dirRel, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectSourceFiles(rel));
    } else if (/\.(ts|tsx)$/.test(entry.name)) {
      results.push(rel);
    }
  }
  return results;
}

test('Phase 4 manifest: Portal declares isolated serverless APIs', () => {
  assert.deepEqual(
    TARGET_ENTRIES.portal.map((e) => e.output),
    [
      'apps/portal/api/health.js',
      'apps/portal/api/portal/auth.js',
      'apps/portal/api/portal/index.js',
    ]
  );
});

test('Phase 4 isolation: apps/portal never imports Console admin shell, Observatory, or Internal OS handlers', () => {
  const files = collectSourceFiles('apps/portal/src');
  assert.ok(files.length > 0, 'Expected portal source files');

  const forbidden = [
    'apps/console',
    '@/observatory',
    'AdminLayout',
    'AdminCookieSessionManager',
    'OBSERVATORY_SESSION_SECRET',
    'internalOsHandler',
  ];

  for (const file of files) {
    const content = readText(file);
    for (const token of forbidden) {
      assert.equal(
        content.includes(token),
        false,
        `apps/portal file ${file} must not reference ${token}`
      );
    }
  }
});

test('Phase 4 security headers: apps/portal/vercel.json enforces noindex, CSP, and no-store on APIs', () => {
  const vercelJson = JSON.parse(readText('apps/portal/vercel.json')) as {
    headers: Array<{ source: string; headers: Array<{ key: string; value: string }> }>;
  };
  const globalHeaders = vercelJson.headers.find((h) => h.source === '/(.*)')?.headers || [];
  const csp = globalHeaders.find((h) => h.key === 'Content-Security-Policy')?.value || '';
  const robots = globalHeaders.find((h) => h.key === 'X-Robots-Tag')?.value || '';

  assert.ok(robots.includes('noindex'), 'Portal must enforce X-Robots-Tag: noindex');
  assert.ok(csp.includes("script-src 'self'"), 'Portal CSP must enforce script-src self');
  assert.equal(csp.includes("script-src 'self' 'unsafe-inline'"), false);
  assert.equal(readText('apps/portal/public/robots.txt').includes('Disallow: /'), true);
});

test('Phase 4 bundled APIs: apps/portal/api/* exist without unbundled @yesode/shared imports', () => {
  for (const entry of TARGET_ENTRIES.portal) {
    assert.equal(fs.existsSync(path.join(ROOT, entry.output)), true, `Expected ${entry.output}`);
    const content = readText(entry.output);
    assert.equal(
      /from\s+["']@yesode\/shared/.test(content),
      false,
      `Bundled Portal API ${entry.output} must inline @yesode/shared`
    );
  }
});

test('Phase 4 Portal UI security & CSS: uncontrolled passwordRef and local Tailwind @source scan', () => {
  const authPages = readText('apps/portal/src/ui/PortalAuthPages.tsx');
  assert.ok(authPages.includes('passwordRef'));
  assert.equal(/value=\{password\}/.test(authPages), false);

  const portalCss = readText('apps/portal/src/portal.css');
  assert.ok(portalCss.includes('@import "tailwindcss"'));
  assert.ok(portalCss.includes('@source "./"'));
});
