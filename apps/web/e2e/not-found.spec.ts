import { expect, test } from '@playwright/test';
import { blockGameHosts } from './block-game-hosts';
import { comparable } from './same-html';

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

for (const path of ['/game/no-such-game', '/games-like/no-such-game', '/no-such-path']) {
  test(`${path} gives the same HTML on every visit`, async ({ request }) => {
    const first = await request.get(path);
    const second = await request.get(path);

    expect(first.status()).toBe(404);
    expect(comparable(await second.text())).toEqual(comparable(await first.text()));
  });
}

test('Surprise me on the Game not-found page lands on a Game that answers 200', async ({
  page,
}) => {
  await page.goto('/game/no-such-game');
  const surprise = page.getByRole('main').getByRole('link', { name: 'Surprise me' });
  await expect(surprise).toHaveAttribute('href', '/surprise');
  await expect(surprise).toHaveAttribute('rel', 'nofollow');

  const [landed] = await Promise.all([
    page.waitForResponse((response) => /\/game\/[a-z0-9-]+$/.test(response.url())),
    surprise.click(),
  ]);

  await expect(page).toHaveURL(/\/game\/[a-z0-9-]+$/);
  expect(landed.status()).toBe(200);
});

test('GET /surprise sends the player to a random Game and is never cached or indexed', async ({
  request,
}) => {
  const response = await request.get('/surprise', { maxRedirects: 0 });

  expect(response.status()).toBe(307);
  expect(response.headers()['location']).toMatch(/^\/game\/[a-z0-9-]+$/);
  expect(response.headers()['cache-control']).toBe('no-store');
  expect(response.headers()['x-robots-tag']).toBe('noindex');
});
