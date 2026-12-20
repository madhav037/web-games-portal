import { expect, test } from '@playwright/test';

test('with SWIPE_FEED off /swipe is not found', async ({ page }) => {
  const response = await page.goto('/swipe');

  expect(response?.status()).toBe(404);
});

for (const path of ['/', '/browse']) {
  test(`with SWIPE_FEED off ${path} has no link to /swipe`, async ({ page }) => {
    await page.goto(path);

    await expect(page.getByRole('main')).toBeVisible();
    await expect(page.locator('a[href="/swipe"]')).toHaveCount(0);
  });
}
