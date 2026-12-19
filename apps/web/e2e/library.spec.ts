import { expect, test } from '@playwright/test';
import { blockGameHosts } from './block-game-hosts';
import { playOnThisDevice } from './sign-in-steps';

test.beforeEach(blockGameHosts);

test('a new device has no recent Games and no Keep playing row', async ({ page }) => {
  await page.goto('/library');
  await expect(page.getByText('Nothing played yet')).toBeVisible();
  await page.getByRole('main').getByRole('link', { name: 'Find a game' }).click();

  await expect(page).toHaveURL('/');
  await expect(page.getByRole('region', { name: 'Keep playing' })).toHaveCount(0);
});

test('a Game opened on this device shows in the Library and in Keep playing until cleared', async ({
  page,
}) => {
  await playOnThisDevice(page, 'golf-orbit');
  await playOnThisDevice(page, 'master-chess');

  await page.goto('/library');
  const recent = page.getByRole('region', { name: 'Recently played' }).getByRole('listitem');
  await expect(recent).toHaveText(['Master Chess', 'Golf Orbit']);

  await page.goto('/');
  const row = page.getByRole('region', { name: 'Keep playing' });
  await expect(row.getByRole('link')).toHaveText(['Master Chess', 'Golf Orbit']);

  await row.getByRole('button', { name: 'Clear' }).click();
  await expect(row).toBeHidden();

  await page.goto('/library');
  await expect(page.getByText('Nothing played yet')).toBeVisible();
});

test('an old /recent link opens the Library for good', async ({ page, request }) => {
  const response = await request.get('/recent', { maxRedirects: 0 });
  expect(response.status()).toBe(308);
  expect(response.headers().location).toBe('/library');

  await page.goto('/recent');
  await expect(page).toHaveURL('/library');
  await expect(page.getByRole('heading', { level: 1, name: 'Library' })).toBeVisible();
});

test('a Guest sees the sign-in card on both tabs, and the tab is in the URL so Back works', async ({
  page,
}) => {
  await playOnThisDevice(page, 'golf-orbit');
  await page.goto('/library');
  const tabs = page.getByRole('navigation', { name: 'Library lists' });
  const card = page.getByRole('region', { name: 'Keep your games on every device' });
  const recent = page.getByRole('region', { name: 'Recently played' }).getByRole('listitem');
  await expect(tabs.getByRole('link', { name: 'Recently played' })).toHaveAttribute(
    'aria-current',
    'page',
  );
  await expect(card).toBeVisible();
  await expect(recent).toHaveText(['Golf Orbit']);

  await tabs.getByRole('link', { name: 'Favorites' }).click();
  await expect(page).toHaveURL('/library?tab=favorites');
  await expect(tabs.getByRole('link', { name: 'Favorites' })).toHaveAttribute(
    'aria-current',
    'page',
  );
  await expect(card).toBeVisible();
  await expect(page.getByRole('region', { name: 'Favorites' })).toBeHidden();
  await expect(page.getByRole('region', { name: 'Recently played' })).toHaveCount(0);

  await page.goBack();
  await expect(page).toHaveURL('/library');
  await expect(recent).toHaveText(['Golf Orbit']);
  await card.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
});

test('the Keep playing row takes its space before the page hydrates', async ({ page }) => {
  await playOnThisDevice(page, 'golf-orbit');
  await page.goto('/');
  await expect(page.getByRole('region', { name: 'Keep playing' }).getByRole('link')).toHaveCount(1);

  await page.route('**/_next/static/**', (route) => route.abort());
  await page.reload();

  await expect(page.getByRole('region', { name: 'Keep playing' })).toBeVisible();
});
