import { expect, test } from '@playwright/test';
import type { Category } from '@wgp/api-contract';
import { blockGameHosts } from './block-game-hosts';
import { apiBaseUrl, trustPromises } from './site';

test.beforeEach(blockGameHosts);

test.describe('on desktop', () => {
  test.skip(({ isMobile }) => isMobile, 'desktop layout only');

  test('the Category chip row lists the Categories from the API, each linking to its page', async ({
    page,
    request,
  }) => {
    const response = await request.get(`${apiBaseUrl}/v1/categories`);
    const { data: categories } = (await response.json()) as { data: Category[] };
    expect(categories).toHaveLength(17);

    await page.goto('/');
    const chips = page.getByRole('navigation', { name: 'Categories' }).getByRole('link');

    await expect(chips).toHaveText(categories.map(({ name }) => name));
    for (const [index, { slug }] of categories.entries()) {
      await expect(chips.nth(index)).toHaveAttribute('href', `/category/${slug}`);
    }
  });

  test('every Category chip is at least 44 px tall', async ({ page }) => {
    await page.goto('/');
    const chips = page.getByRole('navigation', { name: 'Categories' }).getByRole('link');

    await expect(chips).toHaveCount(17);
    for (const chip of await chips.all()) {
      expect((await chip.boundingBox())?.height).toBeGreaterThanOrEqual(44);
    }
  });

  for (const width of [768, 1024, 1280, 1440]) {
    test(`at ${width} px every Category chip is on screen without scrolling, also when focused`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.goto('/');
      const chips = page.getByRole('navigation', { name: 'Categories' }).getByRole('link');

      await expect(chips).toHaveCount(17);
      for (const chip of await chips.all()) {
        const box = await chip.boundingBox();
        expect(box?.x).toBeGreaterThanOrEqual(0);
        expect((box?.x ?? 0) + (box?.width ?? width)).toBeLessThanOrEqual(width);
      }
      for (const chip of await chips.all()) {
        await chip.focus();
        await expect(chip).toBeInViewport({ ratio: 1 });
      }
    });
  }

  test('the top bar shows the wordmark and the trust line', async ({ page }) => {
    await page.goto('/');
    const header = page.getByRole('banner');

    await expect(header.getByRole('link', { name: 'Playnest' })).toHaveAttribute('href', '/');
    for (const promise of trustPromises) {
      await expect(header.getByText(promise, { exact: true })).toBeVisible();
    }
  });

  test('the Game page hides the Category chip row', async ({ page }) => {
    await page.goto('/game/master-chess');

    await expect(page.getByRole('navigation', { name: 'Categories' })).toHaveCount(0);
  });

  test.describe('without JavaScript', () => {
    test.use({ javaScriptEnabled: false });

    test('the search field submits to /search?q=', async ({ page }) => {
      await page.goto('/');
      const search = page.getByRole('search').getByRole('searchbox', { name: 'Search games' });

      await search.fill('master chess');
      await search.press('Enter');

      await expect(page).toHaveURL('/search?q=master+chess');
    });
  });
});

test('the Category chip row and search field are hidden on a phone', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'phone layout only');
  await page.goto('/');

  await expect(page.getByRole('navigation', { name: 'Categories' })).toBeHidden();
  await expect(page.getByRole('searchbox', { name: 'Search games' })).toBeHidden();
});
