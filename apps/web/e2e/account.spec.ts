import { expect, type Page, test } from '@playwright/test';
import { blockGameHosts } from './block-game-hosts';
import { playOnThisDevice, signInFromHeader, uniqueEmail, useFreshClientIp } from './sign-in-steps';

test.beforeEach(async ({ page }, testInfo) => {
  await blockGameHosts({ page });
  await useFreshClientIp(page, testInfo, '100.64.75');
});

const header = (page: Page) => page.getByRole('banner');

test('deleting the Account after confirming signs out and empties the device lists', async ({
  page,
  request,
}) => {
  await page.goto('/');
  await signInFromHeader(page, request, uniqueEmail('delete'));
  await playOnThisDevice(page, 'golf-orbit');

  await page.goto('/account');
  const library = page.getByRole('region', { name: 'Your Library' });
  await expect(library).toContainText('0 Favorites · 1 Recently played');
  await expect(library.getByRole('link', { name: 'Open your Library' })).toHaveAttribute(
    'href',
    '/library',
  );

  const deleteLink = page.getByRole('button', { name: 'Delete my account' });
  await deleteLink.click();
  const confirm = page.getByRole('group', { name: 'Delete your account?' });
  await expect(confirm.getByRole('heading', { name: 'Delete your account?' })).toBeFocused();
  await expect(confirm.getByText('Your Favorites and Recently played')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Log out everywhere' })).toBeHidden();
  await confirm.getByRole('button', { name: 'Keep my account' }).click();
  await expect(confirm).toBeHidden();
  await expect(deleteLink).toBeFocused();

  await deleteLink.click();
  await confirm.getByRole('button', { name: 'Delete my account' }).click();

  await expect(page.getByRole('heading', { name: 'Your account is deleted' })).toBeVisible();
  await expect(header(page).getByRole('button', { name: 'Log in' })).toBeVisible();
  await page.goto('/');
  await expect(page.getByRole('region', { name: 'Keep playing' })).toHaveCount(0);
  await page.goto('/library');
  await expect(page.getByText('Nothing played yet')).toBeVisible();
  await page.goto('/account');
  await expect(page.getByText("You're not logged in on this device.")).toBeVisible();
});

test('signing out everywhere ends the sign-in on the other device too', async ({
  page,
  browser,
  request,
}, testInfo) => {
  const email = uniqueEmail('everywhere');
  await page.goto('/');
  await signInFromHeader(page, request, email);

  const other = await browser.newContext();
  try {
    const laptop = await other.newPage();
    await blockGameHosts({ page: laptop });
    await useFreshClientIp(laptop, testInfo, '100.64.75');
    await laptop.goto('/');
    await signInFromHeader(laptop, request, email);

    await page.goto('/account');
    await page.getByRole('button', { name: 'Log out everywhere' }).click();
    await expect(page).toHaveURL('/');
    await expect(header(page).getByRole('button', { name: 'Log in' })).toBeVisible();

    await laptop.goto('/account');
    await expect(laptop.getByText("You're not logged in on this device.")).toBeVisible();
    await expect(header(laptop).getByRole('button', { name: 'Log in' })).toBeVisible();
  } finally {
    await other.close();
  }
});

test('an account page left open after signing out everywhere says so instead of a network error', async ({
  page,
  browser,
  request,
}, testInfo) => {
  const email = uniqueEmail('stale');
  await page.goto('/');
  await signInFromHeader(page, request, email);
  await page.goto('/account');
  await expect(page.getByRole('region', { name: 'Your Library' })).toBeVisible();

  const other = await browser.newContext();
  try {
    const laptop = await other.newPage();
    await blockGameHosts({ page: laptop });
    await useFreshClientIp(laptop, testInfo, '100.64.75');
    await laptop.goto('/');
    await signInFromHeader(laptop, request, email);
    await laptop.goto('/account');
    await laptop.getByRole('button', { name: 'Log out everywhere' }).click();
    await expect(laptop).toHaveURL('/');
  } finally {
    await other.close();
  }

  await page.getByRole('button', { name: 'Log out everywhere' }).click();
  await expect(page.getByText("You're not logged in on this device.")).toBeVisible();
  await expect(header(page).getByRole('button', { name: 'Log in' })).toBeVisible();
  await expect(page.getByRole('main').getByRole('alert')).toHaveCount(0);
});
