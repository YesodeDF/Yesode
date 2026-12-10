import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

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

test('Brand Identity Isolation: Portal & Console share brand.css, Console excludes legacy global.scss, and /brand assets match', () => {
  const rootDir = process.cwd();
  const consoleMain = fs.readFileSync(path.join(consoleSrc, 'main.tsx'), 'utf8');
  const consoleCss = fs.readFileSync(path.join(consoleSrc, 'console.css'), 'utf8');
  const portalCss = fs.readFileSync(path.join(rootDir, 'apps/portal/src/portal.css'), 'utf8');

  assert.equal(consoleMain.includes('global.scss'), false);
  assert.ok(consoleCss.includes('@yesode/shared/brand/brand.css'));
  assert.ok(portalCss.includes('@yesode/shared/brand/brand.css'));
  assert.equal(fs.existsSync(path.join(rootDir, 'apps/console/public/logo.svg')), false);

  const brandFiles = [
    'yesode-logo-horizontal.png',
    'yesode-mark-light.png',
    'yesode-mark-navy.png',
    'yesode-mark-amber.png',
  ];
  for (const file of brandFiles) {
    const consolePath = path.join(rootDir, 'apps/console/public/brand', file);
    const portalPath = path.join(rootDir, 'apps/portal/public/brand', file);
    assert.ok(fs.existsSync(consolePath), `Missing console brand asset: ${file}`);
    assert.ok(fs.existsSync(portalPath), `Missing portal brand asset: ${file}`);
    const hashA = crypto.createHash('sha256').update(fs.readFileSync(consolePath)).digest('hex');
    const hashB = crypto.createHash('sha256').update(fs.readFileSync(portalPath)).digest('hex');
    assert.equal(hashA, hashB, `Brand asset hash mismatch for ${file}`);
  }
});
