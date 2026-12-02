import { expect, test } from '@playwright/test';
import { blockGameHosts } from './block-game-hosts';

test.beforeEach(blockGameHosts);

test('a new device has no recent Games and no Keep playing row', async ({ page }) => {
  await page.goto('/recent');
  await expect(page.getByText('Nothing played yet')).toBeVisible();
  await page.getByRole('main').getByRole('link', { name: 'Find a game' }).click();

  await expect(page).toHaveURL('/');
  await expect(page.getByRole('region', { name: 'Keep playing' })).toHaveCount(0);
});

test('a Game opened on this device shows in Recent and in Keep playing until cleared', async ({
  page,
}) => {
  await page.goto('/game/golf-orbit');
  await page.goto('/game/master-chess');

  await page.goto('/recent');
  const recent = page.getByRole('main').getByRole('listitem');
  await expect(recent).toHaveText(['Master Chess', 'Golf Orbit']);

  await page.goto('/');
  const row = page.getByRole('region', { name: 'Keep playing' });
  await expect(row.getByRole('link')).toHaveText(['Master Chess', 'Golf Orbit']);

  await row.getByRole('button', { name: 'Clear' }).click();
  await expect(row).toBeHidden();

  await page.goto('/recent');
  await expect(page.getByText('Nothing played yet')).toBeVisible();
});

test('the Keep playing row takes its space before the page hydrates', async ({ page }) => {
  await page.goto('/game/golf-orbit');
  await page.goto('/');
  await expect(page.getByRole('region', { name: 'Keep playing' }).getByRole('link')).toHaveCount(1);

  await page.route('**/_next/static/**', (route) => route.abort());
  await page.reload();

  await expect(page.getByRole('region', { name: 'Keep playing' })).toBeVisible();
});
