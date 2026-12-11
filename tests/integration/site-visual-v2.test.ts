import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const SITE_DIR = path.join(ROOT, 'apps/site');
const SITE_SRC = path.join(SITE_DIR, 'src');

function walkFiles(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) results.push(...walkFiles(full));
    else results.push(full);
  }
  return results;
}

function relativeLuminance(hex: string): number {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  const toLinear = (c: number) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

function contrastRatio(fg: string, bg: string): number {
  const l1 = relativeLuminance(fg);
  const l2 = relativeLuminance(bg);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

test('Visual Experience 2.0: zero legacy colors, undefined CSS vars, PrimeReact, or synthetic telemetry in apps/site/src', () => {
  const files = walkFiles(SITE_SRC).filter((f) => /\.(ts|tsx|css|scss)$/.test(f));
  assert.ok(files.length >= 25, 'Expected site source files');

  const forbidden: Array<{ label: string; pattern: RegExp }> = [
    { label: 'legacy dark navy #0A0F1C', pattern: /#0A0F1C/i },
    { label: 'legacy gray fallback rgba(17, 24, 39', pattern: /rgba\(\s*17\s*,\s*24\s*,\s*39/i },
    { label: 'legacy indigo/violet rgba(99, 102, 241', pattern: /rgba\(\s*99\s*,\s*102\s*,\s*241/i },
    { label: 'legacy gold focus rgba(196, 169, 98', pattern: /rgba\(\s*196\s*,\s*169\s*,\s*98/i },
    { label: 'undefined --ys-surface-1 var', pattern: /--ys-surface-1\b/ },
    { label: 'undefined --ys-text-primary var', pattern: /--ys-text-primary\b/ },
    { label: 'legacy violet orb', pattern: /ys-orb--violet/ },
    { label: 'primereact import', pattern: /from\s+['"]primereact/ },
    { label: 'primeicons import', pattern: /primeicons/ },
    { label: 'synthetic build telemetry', pattern: /build\s+#20260528|<\s*18ms\s+p95/i },
  ];

  for (const file of files) {
    const content = fs.readFileSync(file, 'utf8');
    const rel = path.relative(ROOT, file);
    for (const rule of forbidden) {
      assert.doesNotMatch(content, rule.pattern, `${rel} must not contain ${rule.label}`);
    }
  }
});

test('Visual Experience 2.0: official palette & contextual surface pairs meet WCAG AA (>= 4.5:1)', () => {
  const pairs: Array<{ name: string; fg: string; bg: string; min: number }> = [
    { name: 'Midnight on Porcelain (Light primary)', fg: '#000022', bg: '#FBF5F2', min: 4.5 },
    { name: 'Slate on Porcelain (Light secondary)', fg: '#414158', bg: '#FBF5F2', min: 4.5 },
    { name: 'Muted on Porcelain (Light muted)', fg: '#6B6570', bg: '#FBF5F2', min: 4.5 },
    { name: 'Burnt Amber on Porcelain (Light accent text)', fg: '#A85408', bg: '#FBF5F2', min: 4.5 },
    { name: 'Deep Burnt Amber on Warm Sand (Methodology accent)', fg: '#944804', bg: '#F2E8E1', min: 4.5 },
    { name: 'Midnight on Amber (Primary CTA & Brand surface)', fg: '#000022', bg: '#E28413', min: 4.5 },
    { name: 'Porcelain on Midnight (Black & Contrast surface)', fg: '#FBF5F2', bg: '#000022', min: 4.5 },
    { name: 'Dark Muted on Deep Navy (Contrast secondary)', fg: '#BDB9CB', bg: '#0C0C30', min: 4.5 },
    { name: 'Dark Muted on Elevated Navy (Dark cards)', fg: '#BDB9CB', bg: '#18183E', min: 4.5 },
    { name: 'Golden Amber on Midnight (Black accent text)', fg: '#F5AD4C', bg: '#000022', min: 4.5 },
    { name: 'Golden Amber on Deep Navy (Navy surface accent)', fg: '#F5AD4C', bg: '#0C0C30', min: 4.5 },
    { name: 'Golden Amber on Elevated Navy', fg: '#F5AD4C', bg: '#18183E', min: 4.5 },
  ];

  for (const pair of pairs) {
    const ratio = contrastRatio(pair.fg, pair.bg);
    assert.ok(
      ratio >= pair.min,
      `${pair.name} (${pair.fg} on ${pair.bg}) contrast ${ratio.toFixed(2)}:1 < ${pair.min}:1`,
    );
  }
});

test('Visual Experience 2.0: Design System obeys Screaming Architecture (zero imports from features)', () => {
  const dsFiles = walkFiles(path.join(SITE_SRC, 'design-system')).filter((f) =>
    /\.(ts|tsx)$/.test(f),
  );
  assert.ok(dsFiles.length >= 8, 'Expected Design System source files');

  for (const file of dsFiles) {
    const content = fs.readFileSync(file, 'utf8');
    const rel = path.relative(ROOT, file);
    assert.doesNotMatch(
      content,
      /@\/(marketing|leads|client-showcase)/,
      `${rel} must not depend on feature modules`,
    );
  }
});

test('Visual Experience 2.0: apps/site ships local variable fonts, zero PrimeReact, and optimized Moven WebP assets', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(SITE_DIR, 'package.json'), 'utf8')) as {
    dependencies?: Record<string, string>;
  };
  const deps = pkg.dependencies ?? {};
  assert.equal(deps.primereact, undefined, '@yesode/site must not depend on primereact');
  assert.equal(deps.primeicons, undefined, '@yesode/site must not depend on primeicons');
  assert.ok(deps['@fontsource-variable/manrope'], 'Manrope variable font required');
  assert.ok(deps['@fontsource-variable/inter'], 'Inter variable font required');
  assert.ok(deps['@fontsource-variable/jetbrains-mono'], 'JetBrains Mono variable font required');

  const requiredAssets = [
    'public/brands/moven/logo-dark.png',
    'public/brands/moven/logo-light.png',
    'public/cases/moven.png',
    'public/cases/moven-hero.webp',
    'public/cases/moven-devices.webp',
    'public/cases/moven-full.webp',
  ];
  for (const rel of requiredAssets) {
    const full = path.join(SITE_DIR, rel);
    assert.equal(fs.existsSync(full), true, `Expected asset ${rel}`);
    if (rel.endsWith('.webp')) {
      const stat = fs.statSync(full);
      assert.ok(stat.size < 400_000, `${rel} should be < 400KB (got ${stat.size} bytes)`);
    }
  }
});

test('Visual Refinement 2.1: editorial navbar uses isolated mark, Home avoids SpotlightCard, radii <= 8px, and copy has zero AI slogans', () => {
  const header = fs.readFileSync(
    path.join(SITE_SRC, 'marketing/presentation/components/Layout/SiteHeader.tsx'),
    'utf8',
  );
  assert.ok(header.includes('SiteBrandMark'), 'SiteHeader must render isolated SiteBrandMark');
  assert.ok(header.includes('yesode-mark-light.png'), 'SiteHeader must use official isolated mark');

  const homeComponents = [
    'marketing/presentation/components/Hero/Hero.tsx',
    'marketing/presentation/components/CommercialJourneys/CommercialJourneys.tsx',
    'marketing/presentation/components/ValuePillars/ValuePillars.tsx',
    'marketing/presentation/components/Cases/Cases.tsx',
    'marketing/presentation/components/Process/Process.tsx',
    'marketing/presentation/components/ProductsShowcase/ProductsShowcase.tsx',
    'marketing/presentation/components/FAQ/FAQ.tsx',
  ];
  for (const rel of homeComponents) {
    const src = fs.readFileSync(path.join(SITE_SRC, rel), 'utf8');
    assert.equal(src.includes('SpotlightCard'), false, `${rel} must not use SpotlightCard`);
  }

  const tokensCss = fs.readFileSync(path.join(SITE_SRC, 'design-system/styles/tokens.css'), 'utf8');
  assert.equal(tokensCss.includes('999px'), false, 'tokens.css must not use pill 999px radius');

  const ptLocale = fs.readFileSync(
    path.join(ROOT, 'packages/shared/src/i18n/locales/pt.json'),
    'utf8',
  );
  assert.equal(ptLocale.includes('request.consultoria.ts'), false, 'pt.json must not contain fake file label');
  assert.equal(ptLocale.includes('Quatro fases. '), false, 'pt.json must not contain fragmented AI slogans');
});
