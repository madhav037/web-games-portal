import { expect, type Page, test } from '@playwright/test';
import { blockGameHosts } from './block-game-hosts';

const canHover = (page: Page) => page.evaluate(() => matchMedia('(hover: hover)').matches);

test.beforeEach(blockGameHosts);

test('the home page shows Games as titled tiles that open their Game page', async ({ page }) => {
  await page.goto('/');

  await expect(page.getByRole('heading', { level: 2, name: 'All games' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'All games' })).not.toHaveAttribute('aria-busy');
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
  test.skip(!(await canHover(page)), 'this device has no hover');
  const tile = page.getByRole('link', { name: 'Master Chess' });

  await tile.hover();

  await expect(tile).toHaveCSS('translate', 'none');
  await expect(tile).toHaveCSS('rotate', 'none');
});

test.describe('at 360 px wide', () => {
  test.use({ viewport: { width: 360, height: 780 } });

  test('the home page shows Games in two columns with no sideways scroll', async ({ page }) => {
    await page.goto('/');
    const tiles = page.getByRole('region', { name: 'All games' }).getByRole('listitem');
    await expect(tiles.nth(2)).toBeVisible();

    const [first, second, third] = await Promise.all(
      [0, 1, 2].map((index) => tiles.nth(index).boundingBox()),
    );
    expect(second?.y).toBe(first?.y);
    expect(second?.x).toBeGreaterThan(first?.x ?? Infinity);
    expect(third?.x).toBe(first?.x);
    expect(third?.y).toBeGreaterThan(first?.y ?? Infinity);

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBe(0);
  });
});
