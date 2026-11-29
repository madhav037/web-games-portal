import { expect, test } from '@playwright/test';

test('a player opens a Game from the home page and gets its sandboxed iframe', async ({ page }) => {
  await page.route(/^https:\/\/([a-z0-9-]+\.)?playgama\.com\//, (route) => route.abort());

  await page.goto('/');
  await expect(page.getByRole('listitem').first()).toBeVisible();
  await page.getByRole('link', { name: 'Master Chess' }).click();

  await expect(page).toHaveURL('/game/master-chess');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Master Chess');
  const frame = page.getByTitle('Play Master Chess');
  await expect(frame).toHaveAttribute('src', 'https://playgama.com/export/game/master-chess');
  await expect(frame).toHaveAttribute(
    'sandbox',
    'allow-scripts allow-same-origin allow-popups allow-forms',
  );
  await expect(frame).toHaveAttribute('allow', 'fullscreen; autoplay; gamepad');
});

test('an unknown Game shows the not-found page with a 404 status', async ({ page }) => {
  const response = await page.goto('/game/no-such-game');

  expect(response?.status()).toBe(404);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Game not found');
});
