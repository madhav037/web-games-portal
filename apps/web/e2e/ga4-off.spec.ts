import { expect, test } from '@playwright/test';
import { blockGameHosts } from './block-game-hosts';
import { fakeGa4, settle } from './fake-ga4';

test.beforeEach(blockGameHosts);

for (const path of ['/', '/game/master-chess']) {
  test(`built without a GA4 ID, ${path} shows no Consent banner and asks no Google host`, async ({
    page,
  }) => {
    const traffic = await fakeGa4(page);
    await page.goto(path);
    await settle(page);

    await expect(page.getByRole('region', { name: 'Analytics cookies' })).toHaveCount(0);
    expect(await page.evaluate(() => 'consentAsk' in document.documentElement.dataset)).toBe(false);
    expect(traffic.googleRequests).toEqual([]);
  });
}

test('built without a GA4 ID, the footer has no Cookie settings', async ({ page }) => {
  await page.goto('/');
  const legal = page.getByRole('navigation', { name: 'Legal' });
  await expect(legal.getByRole('link', { name: 'Contact' })).toBeVisible();
  await expect(legal.getByRole('button', { name: 'Cookie settings' })).toHaveCount(0);
});
