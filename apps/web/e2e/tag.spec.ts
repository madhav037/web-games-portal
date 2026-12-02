import { expect, test } from '@playwright/test';
import { blockGameHosts } from './block-game-hosts';

test.beforeEach(blockGameHosts);

test('a Tag page lists the Games with that Tag under its name and real count', async ({ page }) => {
  const response = await page.goto('/tag/relaxing');

  expect(response?.status()).toBe(200);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Relaxing games');
  await expect(page.getByText('2 games, every one free')).toBeVisible();
  const games = page.getByRole('main').getByRole('list').first().getByRole('link');
  await expect(games).toHaveCount(2);
  await expect(games.filter({ hasText: 'Tile Valley' })).toBeVisible();
});

test('an unknown Tag is a 404', async ({ page }) => {
  const response = await page.goto('/tag/no-such-tag');

  expect(response?.status()).toBe(404);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    'This page is not in the arcade',
  );
});
