import { expect, test } from '@playwright/test';
import { blockGameHosts } from './block-game-hosts';

test.beforeEach(blockGameHosts);

test('a route that does not exist returns 404 inside the site shell with a way back to games', async ({
  page,
  isMobile,
}) => {
  const response = await page.goto('/no-such-page');

  expect(response?.status()).toBe(404);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Wrong turn');
  await expect(page.getByRole('banner').getByRole('link', { name: 'Playnest' })).toBeVisible();
  if (!isMobile) {
    await expect(page.getByRole('navigation', { name: 'Categories' })).toBeVisible();
  }
  const main = page.getByRole('main');
  await expect(main.getByRole('searchbox', { name: 'Search games' })).toBeVisible();
  await expect(main.getByRole('link', { name: /^Play / })).toBeVisible();

  await main.getByRole('link', { name: 'Surprise me' }).click();
  await expect(page).toHaveURL(/\/game\/[a-z0-9-]+$/);
});

test('pages that exist do not carry the not-found pages with them', async ({ request }) => {
  const home = await (await request.get('/')).text();
  const game = await (await request.get('/game/master-chess')).text();

  expect(home).not.toContain('Wrong turn');
  expect(game).not.toContain('has left the arcade');
});
