import { expect, type Locator, type Page, test } from '@playwright/test';
import { fakeAdsenseScript } from './fake-adsense';

test('built with an AdSense client, /ads.txt names it as a direct Google seller', async ({
  request,
}) => {
  const adsTxt = await request.get('/ads.txt');
  expect(adsTxt.status()).toBe(200);
  expect(adsTxt.headers()['content-type']).toBe('text/plain; charset=utf-8');
  expect(adsTxt.headers()['cache-control']).toBe(
    (await request.get('/robots.txt')).headers()['cache-control'],
  );
  expect((await adsTxt.text()).trim()).toBe(
    'google.com, pub-0000000000000000, DIRECT, f08c47fec0942fa0',
  );
});

const slotPage = (fill: 'none' | undefined) => `<!doctype html>
<html${fill ? ` data-fake-adsense-fill="${fill}"` : ''}><head><meta name="viewport" content="width=device-width"></head><body>
<ins class="adsbygoogle" data-testid="tall" style="display:block;width:300px;height:600px"></ins>
<ins class="adsbygoogle" data-testid="wide" style="display:block;width:728px;height:90px"></ins>
<ins class="adsbygoogle" data-testid="hidden" style="display:none"></ins>
<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-0000000000000000"></script>
<script>(window.adsbygoogle = window.adsbygoogle || []).push({}); (window.adsbygoogle = window.adsbygoogle || []).push({});</script>
</body></html>`;

const cssSize = (box: Locator) =>
  box.evaluate((element: HTMLElement) => ({
    width: element.offsetWidth,
    height: element.offsetHeight,
  }));

async function openSlotPage(page: Page, fill?: 'none') {
  const traffic = await fakeAdsenseScript(page);
  await page.route('http://slots.test/', (route) =>
    route.fulfill({ contentType: 'text/html', body: slotPage(fill) }),
  );
  await page.goto('http://slots.test/');
  return traffic;
}

test('the fake AdSense script fills each sized slot with a box of exactly its size', async ({
  page,
}) => {
  const traffic = await openSlotPage(page);

  for (const [slot, width, height] of [
    ['tall', 300, 600],
    ['wide', 728, 90],
  ] as const) {
    const ins = page.getByTestId(slot);
    await expect(ins).toHaveAttribute('data-ad-status', 'filled');
    expect(await cssSize(ins.locator('[data-fake-ad]'))).toEqual({ width, height });
  }
  await expect(page.getByTestId('hidden')).not.toHaveAttribute('data-ad-status');
  expect(traffic.scriptLoads).toHaveLength(1);
  expect(traffic.blockedAdRequests).toEqual([]);
});

test('the fake AdSense script marks slots unfilled when the page asks for no fill', async ({
  page,
}) => {
  await openSlotPage(page, 'none');

  for (const slot of ['tall', 'wide']) {
    const ins = page.getByTestId(slot);
    await expect(ins).toHaveAttribute('data-ad-status', 'unfilled');
    await expect(ins.locator('[data-fake-ad]')).toHaveCount(0);
    expect(await cssSize(ins)).toEqual(
      slot === 'tall' ? { width: 300, height: 600 } : { width: 728, height: 90 },
    );
  }
});

test('the fake AdSense script fills a slot pushed after it loaded', async ({ page }) => {
  await openSlotPage(page);
  await expect(page.getByTestId('tall')).toHaveAttribute('data-ad-status', 'filled');

  await page.evaluate(() => {
    const ins = document.createElement('ins');
    ins.className = 'adsbygoogle';
    ins.dataset.testid = 'late';
    ins.style.cssText = 'display:block;width:300px;height:250px';
    document.body.append(ins);
    (window as unknown as { adsbygoogle: object[] }).adsbygoogle.push({});
  });

  await expect(page.getByTestId('late')).toHaveAttribute('data-ad-status', 'filled');
  expect(await cssSize(page.getByTestId('late').locator('[data-fake-ad]'))).toEqual({
    width: 300,
    height: 250,
  });
});

test('the fake AdSense helper aborts and records any other Google ad host request', async ({
  page,
}) => {
  const traffic = await openSlotPage(page);
  await page.evaluate(() =>
    fetch('https://googleads.g.doubleclick.net/pagead/ads?client=x').catch(() => undefined),
  );
  await expect
    .poll(() => traffic.blockedAdRequests)
    .toEqual(['https://googleads.g.doubleclick.net/pagead/ads?client=x']);
});
