import { execFileSync } from 'node:child_process';
import { expect, type Page, test } from '@playwright/test';
import { blockGameHosts } from './block-game-hosts';
import { apiBaseUrl, fakePlaygamaUrl } from './site';

test.beforeEach(blockGameHosts);

const gameLink = (page: Page) => page.getByRole('main').locator('a[href="/game/tile-valley"]');

const pagesListingTheGame = ['/', '/category/puzzle', '/search?q=tile%20valley'];

test('a Game whose page stops answering leaves the site after the health check', async ({
  page,
  request,
}) => {
  test.setTimeout(120_000);
  for (const path of pagesListingTheGame) {
    await page.goto(path);
    await expect(gameLink(page).first()).toBeVisible();
  }

  expect((await request.post(`${fakePlaygamaUrl}/__fake/games/tile-valley/broken`)).status()).toBe(
    204,
  );
  execFileSync('pnpm', ['--workspace-root', 'health-check'], { stdio: 'inherit' });

  await expect
    .poll(async () => (await request.get(`${apiBaseUrl}/v1/games/tile-valley`)).status(), {
      timeout: 60_000,
    })
    .toBe(404);
  for (const path of pagesListingTheGame) {
    await expect(async () => {
      await page.goto(path);
      await expect(gameLink(page)).toHaveCount(0);
    }).toPass({ timeout: 30_000 });
  }
  await expect(async () => {
    const response = await page.goto('/game/tile-valley');
    expect(response?.status()).toBe(404);
  }).toPass({ timeout: 30_000 });
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/has left the arcade$/);
});
