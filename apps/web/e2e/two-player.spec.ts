import { expect, test } from '@playwright/test';
import { blockGameHosts } from './block-game-hosts';

test.beforeEach(blockGameHosts);

const sameScreenGames = ['/game/backgammon', '/game/master-chess'];

test('the two-player page lists every Same-screen 2-player Game and nothing else', async ({
  page,
}) => {
  const response = await page.goto('/two-player');

  expect(response?.status()).toBe(200);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Two players, one screen');
  await expect(page.getByText('2 games for two people side by side. Grab a friend.')).toBeVisible();
  const all = page.getByRole('region', { name: 'All 2 games' });
  const hrefs = await all
    .locator('a[href^="/game/"]')
    .evaluateAll((links) => links.map((link) => link.getAttribute('href')));
  expect(hrefs.sort()).toEqual(sameScreenGames);
  await expect(all.getByRole('link', { name: 'Show more games' })).toHaveCount(0);
});

test('the two-player page puts the first two Games side by side, named for screen readers', async ({
  page,
}) => {
  await page.goto('/two-player');

  const versus = page.getByRole('group', { name: 'Player 1 versus Player 2' });
  const links = versus.getByRole('link');
  await expect(links).toHaveCount(2);
  for (const link of await links.all()) await expect(link).toHaveAccessibleName(/\S/);
  await links.first().focus();
  await expect(links.first()).toBeFocused();
});

test('a page past the end of the two-player list still shows every Game it has', async ({
  page,
}) => {
  await page.goto('/two-player?page=2');

  const hrefs = await page
    .getByRole('region', { name: 'All 2 games' })
    .locator('a[href^="/game/"]')
    .evaluateAll((links) => links.map((link) => link.getAttribute('href')));
  expect(hrefs.sort()).toEqual(sameScreenGames);
});

test('the 2 Player & Multiplayer Category page leads to the two-player page', async ({ page }) => {
  await page.goto('/category/2-player-multiplayer');

  await page.getByRole('link', { name: /Two players, one screen/ }).click();

  await expect(page).toHaveURL('/two-player');
});
