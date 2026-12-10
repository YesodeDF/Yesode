import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { readInitialTheme } from '../../packages/shared/src/theme/themePersistence.ts';

const consoleSrc = path.resolve(process.cwd(), 'apps/console/src');

test('Console Mobile-First Design System: sans-serif tokens, 44px touch targets, 16px mobile inputs, safe areas, and reduced motion', () => {
  const consoleCss = fs.readFileSync(path.join(consoleSrc, 'console.css'), 'utf8');
  const tokensCss = fs.readFileSync(path.join(consoleSrc, 'presentation/styles/tokens.css'), 'utf8');
  const responsiveCss = fs.readFileSync(
    path.join(consoleSrc, 'presentation/styles/responsive.css'),
    'utf8',
  );

  assert.equal(consoleCss.includes('Times New Roman'), false);
  assert.ok(tokensCss.includes('--font-sans'));
  assert.ok(tokensCss.includes('--touch-target-min: 44px'));
  assert.ok(responsiveCss.includes('font-size: 16px'));
  assert.ok(responsiveCss.includes('env(safe-area-inset-bottom'));
  assert.ok(responsiveCss.includes('prefers-reduced-motion'));
  assert.ok(responsiveCss.includes('.ys-mobile-bottom-nav'));
});

test('Console Adaptive Shell: AdminLayout uses MobileTopBar, MobileBottomNavigation, MoreNavigation, and 2FA modal', () => {
  const layout = fs.readFileSync(
    path.join(consoleSrc, 'observatory/presentation/AdminLayout.tsx'),
    'utf8',
  );
  assert.ok(layout.includes('MobileTopBar'));
  assert.ok(layout.includes('MobileBottomNavigation'));
  assert.ok(layout.includes('MoreNavigation'));
  assert.ok(layout.includes('ys-console-shell'));
  assert.ok(layout.includes('ys-desktop-sidebar'));
  assert.ok(layout.includes('ys-console-main'));
});

test('Console Finance & SEO UX: FinancePage requires confirmation + real account selection; SeoRoutes avoids window.prompt', () => {
  const financePage = fs.readFileSync(path.join(consoleSrc, 'finance/FinancePage.tsx'), 'utf8');
  assert.ok(financePage.includes('ConfirmActionDialog'));
  assert.ok(financePage.includes('finance-meta'));
  assert.equal(financePage.includes('accountId: 1'), false);

  const seoRoutes = fs.readFileSync(path.join(consoleSrc, 'seo/presentation/SeoRoutes.tsx'), 'utf8');
  assert.equal(seoRoutes.includes('window.prompt'), false);
  assert.ok(seoRoutes.includes('ConfirmActionDialog'));
  assert.ok(seoRoutes.includes('ys-tabs-scroll'));
});

test('Brand Identity Isolation: all 4 apps share brand.css & identical /brand assets, default theme is light, and legacy logo.svg is removed', () => {
  const rootDir = process.cwd();
  const consoleMain = fs.readFileSync(path.join(consoleSrc, 'main.tsx'), 'utf8');
  const consoleCss = fs.readFileSync(path.join(consoleSrc, 'console.css'), 'utf8');
  const portalCss = fs.readFileSync(path.join(rootDir, 'apps/portal/src/portal.css'), 'utf8');
  const siteCss = fs.readFileSync(path.join(rootDir, 'apps/site/src/site.css'), 'utf8');
  const labsCss = fs.readFileSync(path.join(rootDir, 'apps/labs/src/labs.css'), 'utf8');

  assert.equal(consoleMain.includes('global.scss'), false);
  assert.ok(consoleCss.includes('@yesode/shared/brand/brand.css'));
  assert.ok(portalCss.includes('@yesode/shared/brand/brand.css'));
  assert.ok(siteCss.includes('@yesode/shared/brand/brand.css'));
  assert.ok(labsCss.includes('@yesode/shared/brand/brand.css'));
  assert.equal(readInitialTheme(), 'light');

  for (const app of ['site', 'labs', 'portal', 'console']) {
    assert.equal(
      fs.existsSync(path.join(rootDir, 'apps', app, 'public/logo.svg')),
      false,
      `Orphan legacy logo.svg must not exist in apps/${app}/public`,
    );
  }

  const brandFiles = [
    'yesode-logo-horizontal.png',
    'yesode-mark-light.png',
    'yesode-mark-navy.png',
    'yesode-mark-amber.png',
  ];
  for (const file of brandFiles) {
    const hashes = ['site', 'labs', 'portal', 'console'].map((app) => {
      const p = path.join(rootDir, 'apps', app, 'public/brand', file);
      assert.ok(fs.existsSync(p), `Missing brand asset in apps/${app}: ${file}`);
      return crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
    });
    assert.ok(
      hashes.every((h) => h === hashes[0]),
      `Brand asset hash mismatch across apps for ${file}`,
    );
  }
});
