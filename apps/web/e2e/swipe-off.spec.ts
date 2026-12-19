import { expect, test } from '@playwright/test';

test('with SWIPE_FEED off /swipe is not found', async ({ page }) => {
  const response = await page.goto('/swipe');

  expect(response?.status()).toBe(404);
});
