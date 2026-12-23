import { expect, test } from '@playwright/test';
import { blockGameHosts } from './block-game-hosts';
import { fakeAdsenseScript } from './fake-adsense';
import { settle } from './fake-ga4';

test.beforeEach(blockGameHosts);

for (const path of ['/', '/game/master-chess']) {
  test(`built without an AdSense client, ${path} has no ad markup and asks no Google ad host`, async ({
    page,
  }) => {
    const traffic = await fakeAdsenseScript(page);
    const response = await page.goto(path);
    await settle(page);

    expect(await response?.text()).not.toContain('adsbygoogle');
    expect(await page.content()).not.toContain('adsbygoogle');
    expect(traffic.scriptLoads).toEqual([]);
    expect(traffic.blockedAdRequests).toEqual([]);
  });
}

test('built without an AdSense client, /ads.txt is not found', async ({ request }) => {
  expect((await request.get('/ads.txt')).status()).toBe(404);
});
