import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const SITE_PUBLIC = path.resolve(ROOT, 'apps/site/public');
const SITE_DIST = path.resolve(ROOT, 'apps/site/dist');
const LABS_PUBLIC = path.resolve(ROOT, 'apps/labs/public');

const REQUIRED_AI_CRAWLERS = [
  'OAI-SearchBot',
  'GPTBot',
  'ClaudeBot',
  'PerplexityBot',
  'Google-Extended',
];

function assert(cond: unknown, msg: string): void {
  if (!cond) {
    throw new Error(`[verify-geo] FAIL: ${msg}`);
  }
}

function checkRobots(filePath: string, label: string): void {
  const raw = fs.readFileSync(filePath, 'utf8');
  for (const bot of REQUIRED_AI_CRAWLERS) {
    const pattern = new RegExp(`User-agent:\\s*${bot}[\\s\\S]*?Allow:\\s*/`, 'i');
    assert(pattern.test(raw), `${label} must explicitly allow ${bot}`);
  }
}

function checkLlmsTxt(): void {
  const llms = fs.readFileSync(path.join(SITE_PUBLIC, 'llms.txt'), 'utf8');
  assert(llms.includes('contact@yesode.com'), 'llms.txt must use contact@yesode.com');
  assert(llms.includes('Filipe Nogueira') && llms.includes('Davi Ribeiro'), 'llms.txt must list leadership');
  assert(llms.includes('/pt/sobre') && llms.includes('/en/about'), 'llms.txt must link About pages');
}

function checkPrerenderedJsonLd(): void {
  if (!fs.existsSync(SITE_DIST)) {
    console.warn('[verify-geo] apps/site/dist not found; skipping prerendered HTML check.');
    return;
  }
  const targets = [
    'pt/index.html',
    'en/index.html',
    'pt/sobre/index.html',
    'en/about/index.html',
  ];
  for (const rel of targets) {
    const full = path.join(SITE_DIST, rel);
    assert(fs.existsSync(full), `Missing prerendered file: ${rel}`);
    const html = fs.readFileSync(full, 'utf8');
    assert(/<h1[^>]*>/.test(html), `${rel} missing <h1> in initial HTML`);
    assert(/rel="canonical"/.test(html), `${rel} missing canonical link`);
    assert(/hreflang="pt-BR"/.test(html) && /hreflang="en"/.test(html), `${rel} missing hreflang alternates`);
    assert(html.includes('"@type":"Organization"') || html.includes('"@type": "Organization"'), `${rel} missing Organization JSON-LD`);
    assert(html.includes('Filipe Nogueira') && html.includes('Davi Ribeiro'), `${rel} missing founder Person entities in JSON-LD`);
  }
}

checkRobots(path.join(SITE_PUBLIC, 'robots.txt'), 'apps/site/public/robots.txt');
checkRobots(path.join(LABS_PUBLIC, 'robots.txt'), 'apps/labs/public/robots.txt');
checkLlmsTxt();
checkPrerenderedJsonLd();

console.log('[verify-geo] OK: AI crawlers, llms.txt, Organization/Person JSON-LD, canonical, hreflang, and initial HTML verified.');
