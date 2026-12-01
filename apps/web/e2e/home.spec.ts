import { expect, type Page, test } from '@playwright/test';

const canHover = (page: Page) => page.evaluate(() => matchMedia('(hover: hover)').matches);

test.beforeEach(async ({ page }) => {
  await page.route(/^https:\/\/([a-z0-9-]+\.)?playgama\.com\//, (route) => route.abort());
});

test('the home page shows Games as titled tiles that open their Game page', async ({ page }) => {
  await page.goto('/');

  await expect(page.getByRole('heading', { level: 2, name: 'All games' })).toBeVisible();
  const tile = page.getByRole('link', { name: 'Master Chess' });
  await expect(tile).toHaveText('Master Chess');
  await expect(tile.locator('img')).toHaveAttribute('alt', '');

  await tile.click();
  await expect(page).toHaveURL('/game/master-chess');
});

test('a tile lifts and tilts on hover', async ({ page }) => {
  await page.goto('/');
  test.skip(!(await canHover(page)), 'this device has no hover');
  const tile = page.getByRole('link', { name: 'Master Chess' });

  await tile.hover();

  await expect(tile).toHaveCSS('translate', '0px -4px');
  await expect(tile).toHaveCSS('rotate', '-1.2deg');
});

test('a hovered tile stays still when the device asks for reduced motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  const tile = page.getByRole('link', { name: 'Master Chess' });

  await tile.hover();

  await expect(tile).toHaveCSS('translate', 'none');
  await expect(tile).toHaveCSS('rotate', 'none');
});
