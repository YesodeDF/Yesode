import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const SITE_DIR = path.resolve(process.cwd(), 'apps/site');

function collectFiles(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  return entries.flatMap((entry) => {
    const full = path.join(dir, entry.name);
    return entry.isDirectory() ? collectFiles(full) : [full];
  });
}

test('Site isolation: apps/site/api/ exposes only health.js and leads.js', () => {
  const apiDir = path.join(SITE_DIR, 'api');
  const files = collectFiles(apiDir)
    .map((f) => path.relative(apiDir, f).replace(/\\/g, '/'))
    .sort();

  assert.deepEqual(files, ['health.js', 'leads.js']);
});

test('Site isolation: apps/site/src/ never imports auth, admin, or FreeTools modules', () => {
  const srcFiles = collectFiles(path.join(SITE_DIR, 'src')).filter((f) =>
    /\.(ts|tsx)$/.test(f)
  );
  assert.ok(srcFiles.length >= 3);

  const forbiddenPatterns = [
    /AuthContext/,
    /useAuth/,
    /SecretLoginModal/,
    /AdminRoutes/,
    /AdminLoginPage/,
    /ProtectedRoute/,
    /FreeToolsPage/,
    /\/admin/,
    /\/login/,
  ];

  for (const file of srcFiles) {
    const content = fs.readFileSync(file, 'utf8');
    for (const pattern of forbiddenPatterns) {
      assert.doesNotMatch(
        content,
        pattern,
        `${path.basename(file)} must not reference ${pattern}`
      );
    }
  }
});

test('Site isolation: apps/site/public/sitemap.xml contains 54 institutional URLs and zero tools/admin URLs', () => {
  const sitemapPath = path.join(SITE_DIR, 'public/sitemap.xml');
  const xml = fs.readFileSync(sitemapPath, 'utf8');
  const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);

  assert.equal(locs.length, 54);
  for (const loc of locs) {
    assert.ok(loc.startsWith('https://yesode.com/'), `Unexpected host in ${loc}`);
    assert.doesNotMatch(loc, /\/(ferramentas|tools|herramientas|admin|login)(\/|$)/i);
  }
});

test('Site isolation: apps/site/vercel.json excludes admin/cron/media rewrites', () => {
  const vercelJson = JSON.parse(fs.readFileSync(path.join(SITE_DIR, 'vercel.json'), 'utf8')) as {
    rewrites?: unknown[];
  };
  assert.doesNotMatch(
    JSON.stringify(vercelJson.rewrites || []),
    /observatory\/ops|media-download|media-info|send-invite/i,
  );
});
