import { expect, test } from '@playwright/test';
import { blockGameHosts } from './block-game-hosts';

test.beforeEach(blockGameHosts);

const pageSearch = (page: import('@playwright/test').Page) =>
  page.getByRole('main').getByRole('searchbox', { name: 'Search games' });

test('the desktop top bar search opens results for what was typed', async ({ page, isMobile }) => {
  test.skip(isMobile, 'the top bar field is desktop only');
  await page.goto('/');

  const field = page.getByRole('banner').getByRole('searchbox', { name: 'Search games' });
  await field.fill('golf');
  await field.press('Enter');

  await expect(page).toHaveURL('/search?q=golf');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Results for “golf”');
  await expect(page.getByRole('region', { name: 'Results' }).getByRole('link').first()).toHaveText(
    'Golf Orbit',
  );
});

test('the phone Search tab opens a page with a ready search field', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'the tab bar is phone only');
  await page.goto('/');

  await page
    .getByRole('navigation', { name: 'Main' })
    .getByRole('link', { name: 'Search' })
    .click();

  await expect(page).toHaveURL('/search');
  await expect(pageSearch(page)).toBeFocused();
  await expect(
    page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Search' }),
  ).toHaveAttribute('aria-current', 'page');
});

test('a misspelled search still finds the Game', async ({ page }) => {
  await page.goto('/search');

  await pageSearch(page).fill('solitare');
  await pageSearch(page).press('Enter');

  await expect(page).toHaveURL('/search?q=solitare');
  await expect(page.getByRole('region', { name: 'Results' }).getByRole('link').first()).toHaveText(
    'Solitaire The Collection',
  );
});

test('a search with no match says so and offers new Games and the Categories', async ({ page }) => {
  await page.goto('/search?q=zzqqxx');

  await expect(page.getByText('No games match “zzqqxx”')).toBeVisible();
  await expect(
    page.getByRole('region', { name: 'New games to try' }).getByRole('link'),
  ).not.toHaveCount(0);
  await expect(page.getByRole('region', { name: 'More categories' })).toBeVisible();
});
