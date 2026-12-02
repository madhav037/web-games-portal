import { expect, type Page, test } from '@playwright/test';

const pageBackground = (page: Page) =>
  page.evaluate(() => getComputedStyle(document.body).backgroundColor);

test('the page carries the Playnest name in its title', async ({ page }) => {
  await page.goto('/');

  await expect(page).toHaveTitle(/Playnest/);
});

test('the page ground follows the device colour scheme', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/');
  expect(await pageBackground(page)).toBe('rgb(255, 252, 247)');

  await page.emulateMedia({ colorScheme: 'dark' });
  expect(await pageBackground(page)).toBe('rgb(20, 17, 27)');
});
