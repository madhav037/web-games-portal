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

test('the Game page gives the game the screen: a back button and the title, no tab bar', async ({
  page,
}) => {
  await page.route(/^https:\/\/([a-z0-9-]+\.)?playgama\.com\//, (route) => route.abort());
  await page.goto('/game/master-chess');

  await expect(page.getByRole('link', { name: 'Back to games' })).toBeVisible();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Master Chess');
  await expect(page.getByRole('navigation', { name: 'Main' })).toBeHidden();
  await expect(page.getByRole('banner')).toBeHidden();
});

test('the back button returns to the home page', async ({ page }) => {
  await page.route(/^https:\/\/([a-z0-9-]+\.)?playgama\.com\//, (route) => route.abort());
  await page.goto('/game/master-chess');

  await page.getByRole('link', { name: 'Back to games' }).click();

  await expect(page).toHaveURL('/');
  await expect(page.getByRole('link', { name: 'Master Chess' })).toBeVisible();
});

test('an unknown Game shows the not-found page with a 404 status', async ({ page }) => {
  const response = await page.goto('/game/no-such-game');

  expect(response?.status()).toBe(404);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Game not found');
});

test('the not-found page explains what happened and offers a way home', async ({ page }) => {
  await page.goto('/game/no-such-game');

  await expect(page.getByText('This game does not exist or is no longer available.')).toBeVisible();
  await page.getByRole('link', { name: 'Back to games' }).click();
  await expect(page).toHaveURL('/');
});

test.describe('at 360 px wide', () => {
  test.use({ viewport: { width: 360, height: 780 } });

  for (const path of ['/game/master-chess', '/game/no-such-game']) {
    test(`${path} has no sideways scroll`, async ({ page }) => {
      await page.route(/^https:\/\/([a-z0-9-]+\.)?playgama\.com\//, (route) => route.abort());
      await page.goto(path);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow).toBe(0);
    });
  }
});
