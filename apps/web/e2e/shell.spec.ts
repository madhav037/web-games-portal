import { expect, test } from '@playwright/test';
import { trustPromises } from './site';

test.describe('on a phone', () => {
  test.skip(({ isMobile }) => !isMobile, 'phone layout only');

  test('the header shows the site name linking home and a search button', async ({ page }) => {
    await page.goto('/');
    const header = page.getByRole('banner');

    await expect(header.getByRole('link', { name: 'Playnest' })).toHaveAttribute('href', '/');
    await expect(header.getByRole('link', { name: 'Search games' })).toHaveAttribute(
      'href',
      '/search',
    );
  });

  test('the trust line shows the three promises', async ({ page }) => {
    await page.goto('/');
    const header = page.getByRole('banner');

    for (const promise of trustPromises) {
      await expect(header.getByText(promise, { exact: true })).toBeVisible();
    }
  });

  test('the tab bar marks Home as the current tab', async ({ page }) => {
    await page.goto('/');
    const tabBar = page.getByRole('navigation', { name: 'Main' });

    await expect(tabBar.getByRole('link')).toHaveText(['Home', 'Browse', 'Search', 'Library']);
    await expect(tabBar.getByRole('link', { name: 'Home' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    await expect(tabBar.locator('[aria-current]')).toHaveCount(1);
  });

  test('every shell control is at least 44 px tall', async ({ page }) => {
    await page.goto('/');
    const controls = page
      .getByRole('banner')
      .getByRole('link')
      .or(page.getByRole('navigation', { name: 'Main' }).getByRole('link'));

    for (const control of await controls.all()) {
      const box = await control.boundingBox();
      expect(box?.height).toBeGreaterThanOrEqual(44);
      expect(box?.width).toBeGreaterThanOrEqual(44);
    }
  });

  test('the tab bar never covers the end of the page', async ({ page }) => {
    await page.goto('/');
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    const footer = await page.getByRole('contentinfo').boundingBox();
    const tabBar = await page.getByRole('navigation', { name: 'Main' }).boundingBox();

    const footerBottom = footer ? footer.y + footer.height : Number.NaN;
    expect(footerBottom, 'footer bottom edge vs tab bar top edge').toBeLessThanOrEqual(
      tabBar?.y ?? Number.NaN,
    );
  });
});

test('the footer says every game here is family-safe', async ({ page }) => {
  await page.goto('/');

  await expect(page.getByRole('contentinfo')).toContainText('Every game here is family-safe.');
});

test('the tab bar is hidden on desktop', async ({ page, isMobile }) => {
  test.skip(isMobile, 'desktop layout only');
  await page.goto('/');

  await expect(page.getByRole('navigation', { name: 'Main' })).toBeHidden();
});
