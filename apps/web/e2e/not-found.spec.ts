import { expect, test } from '@playwright/test';

test('a route that does not exist yet returns 404 inside the site shell with a way home', async ({
  page,
  isMobile,
}) => {
  const response = await page.goto('/browse');

  expect(response?.status()).toBe(404);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Page not found');
  await expect(page.getByText('This page is not in the arcade')).toBeVisible();
  await expect(page.getByRole('banner').getByRole('link', { name: 'Playnest' })).toBeVisible();
  if (!isMobile) {
    await expect(page.getByRole('navigation', { name: 'Categories' })).toBeVisible();
  }

  await page.getByRole('main').getByRole('link', { name: 'Back to games' }).click();
  await expect(page).toHaveURL('/');
});
