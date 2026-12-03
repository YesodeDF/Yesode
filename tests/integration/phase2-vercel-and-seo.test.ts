import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();

function readJson<T>(relPath: string): T {
  return JSON.parse(fs.readFileSync(path.join(ROOT, relPath), 'utf8')) as T;
}

test('Phase 2 redirects: apps/site/vercel.json configures all 13 tool 301s and temporary admin/login redirects', () => {
  const cfg = readJson<{
    redirects: Array<{ source: string; destination: string; permanent: boolean }>;
  }>('apps/site/vercel.json');

  const expectedToolRedirects: Array<[string, string]> = [
    ['/pt/ferramentas', 'https://labs.yesode.com/pt'],
    ['/pt/ferramentas/gerador-qr-pix', 'https://labs.yesode.com/pt/pix'],
    ['/pt/ferramentas/baixar-videos', 'https://labs.yesode.com/pt/media'],
    ['/pt/ferramentas/figurinhas-whatsapp', 'https://labs.yesode.com/pt/sticker'],
    ['/en/tools', 'https://labs.yesode.com/en'],
    ['/en/tools/pix-qr-generator', 'https://labs.yesode.com/en/pix'],
    ['/en/tools/video-downloader', 'https://labs.yesode.com/en/media'],
    ['/en/tools/media-downloader', 'https://labs.yesode.com/en/media'],
    ['/en/tools/whatsapp-stickers', 'https://labs.yesode.com/en/sticker'],
    ['/es/herramientas', 'https://labs.yesode.com/es'],
    ['/es/herramientas/generador-qr-pix', 'https://labs.yesode.com/es/pix'],
    ['/es/herramientas/descargar-videos', 'https://labs.yesode.com/es/media'],
    ['/es/herramientas/stickers-whatsapp', 'https://labs.yesode.com/es/sticker'],
  ];

  for (const [source, destination] of expectedToolRedirects) {
    const rule = cfg.redirects.find((r) => r.source === source);
    assert.ok(rule, `Missing redirect for ${source}`);
    assert.equal(rule.destination, destination);
    assert.equal(rule.permanent, true);
  }

  const loginRedirect = cfg.redirects.find((r) => r.source === '/login');
  assert.equal(loginRedirect?.destination, 'https://console.yesode.com/login');
  assert.equal(loginRedirect?.permanent, false);

  const adminRedirect = cfg.redirects.find((r) => r.source === '/admin');
  assert.equal(adminRedirect?.destination, 'https://console.yesode.com/monitoring');
  assert.equal(adminRedirect?.permanent, false);
});

test('Phase 2 Console indexing: X-Robots-Tag noindex without Disallow: / in robots.txt', () => {
  const consoleCfg = readJson<{
    headers: Array<{ source: string; headers: Array<{ key: string; value: string }> }>;
    crons: Array<{ path: string; schedule: string }>;
  }>('apps/console/vercel.json');

  const rootHeaders = consoleCfg.headers.find((h) => h.source === '/(.*)')?.headers || [];
  const xRobots = rootHeaders.find((h) => h.key === 'X-Robots-Tag');
  assert.ok(xRobots?.value.includes('noindex'));
  assert.ok(xRobots?.value.includes('nofollow'));
  assert.ok(consoleCfg.crons.some((c) => c.path === '/api/observatory/cron'));

  const robotsTxt = fs.readFileSync(path.join(ROOT, 'apps/console/public/robots.txt'), 'utf8');
  assert.ok(robotsTxt.includes('Allow: /'));
  assert.equal(/Disallow:\s*\//i.test(robotsTxt), false);
  assert.equal(/Sitemap:/i.test(robotsTxt), false);
});

test('Phase 2 Labs: media API rewrites and robots.txt sitemap are configured', () => {
  const labsCfg = readJson<{
    rewrites: Array<{ source: string; destination: string }>;
  }>('apps/labs/vercel.json');

  const hasInfo = labsCfg.rewrites.some(
    (r) => r.source === '/api/tools/media-info' && r.destination === '/api/media-info',
  );
  const hasDownload = labsCfg.rewrites.some(
    (r) => r.source === '/api/tools/media-download' && r.destination === '/api/media-download',
  );
  assert.ok(hasInfo);
  assert.ok(hasDownload);

  const robotsTxt = fs.readFileSync(path.join(ROOT, 'apps/labs/public/robots.txt'), 'utf8');
  assert.ok(robotsTxt.includes('Sitemap: https://labs.yesode.com/sitemap.xml'));

  for (const rel of ['apps/site/vercel.json', 'apps/labs/vercel.json', 'apps/console/vercel.json']) {
    const cfg = readJson<{
      rewrites?: Array<{ source: string; destination: string }>;
      redirects?: Array<{ source: string; destination: string }>;
    }>(rel);
    for (const rule of [...(cfg.rewrites || []), ...(cfg.redirects || [])]) {
      assert.equal(/\/\?$/.test(rule.source), false, `${rel}: invalid trailing /? in ${rule.source}`);
    }
  }
});
