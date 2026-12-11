import { test, expect } from '@playwright/test';

test.describe('Yesode Visual Experience 2.0 — Layout, Themes, Mobile & Accessibility', () => {
  test('Desktop Light default, Black Mode toggle, Moven case, and interactive Architecture Diagram', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/pt');

    // Light Mode default
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    await expect(page.locator('h1')).toBeVisible();

    // Zero horizontal overflow
    const desktopOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    );
    expect(desktopOverflow).toBe(true);

    // Real Moven case visible
    await expect(page.locator('#moven-case')).toBeVisible();
    await expect(page.locator('#moven-case img').first()).toBeVisible();

    // Interactive Architecture Diagram node selection updates inspector
    const erpTab = page.locator('#proof button[role="tab"]', { hasText: 'ERP' });
    await erpTab.click();
    await expect(erpTab).toHaveAttribute('aria-selected', 'true');
    await expect(page.locator('#proof .ys-arch__inspector')).toContainText(/ERP/i);

    // Toggle to Black Mode
    await page.getByRole('button', { name: /Switch to Black Mode/i }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  });

  test('Mobile 390x844 has zero horizontal overflow and accessible navigation drawer', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/pt');

    const mobileOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    );
    expect(mobileOverflow).toBe(true);

    const menuBtn = page.getByRole('button', { name: /Open navigation menu/i });
    await expect(menuBtn).toBeVisible();
    const box = await menuBtn.boundingBox();
    expect(box && box.width >= 44 && box.height >= 44).toBe(true);

    await menuBtn.click();
    const drawer = page.getByRole('dialog');
    await expect(drawer).toBeVisible();

    await page.keyboard.press('Escape');
    await expect(drawer).toHaveCount(0);
  });

  test('404 route shows editorial recovery page with noindex', async ({ page }) => {
    await page.goto('/pt/rota-que-nao-existe-v2');
    await expect(page.locator('h1')).toBeVisible();
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/i);
  });
});
