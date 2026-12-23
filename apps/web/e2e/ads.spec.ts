import AxeBuilder from '@axe-core/playwright';
import { expect, type Locator, type Page, test } from '@playwright/test';
import { blockGameHosts } from './block-game-hosts';
import { fakeAdsenseScript } from './fake-adsense';
import { settle } from './fake-ga4';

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

const flagsAtFirstContent = async (page: Page, stored?: object) => {
  await page.addInitScript((record) => {
    if (record) localStorage.setItem('consent', JSON.stringify(record));
    new MutationObserver((_, observer) => {
      if (!document.querySelector('header')) return;
      observer.disconnect();
      (window as unknown as { flagsAtHeader: string[] }).flagsAtHeader = [
        'data-ads-allowed',
        'data-consent-ask',
      ].filter((name) => document.documentElement.hasAttribute(name));
    }).observe(document, { childList: true, subtree: true });
  }, stored);
  const response = await page.goto('/');
  expect(await response?.text()).not.toContain('data-ads-allowed=');
  return page.evaluate(() => (window as unknown as { flagsAtHeader?: string[] }).flagsAtHeader);
};

const daysAgo = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString();

test('before first paint, ad spaces are allowed only by a stored choice that allows ads', async ({
  page,
}) => {
  expect(
    await flagsAtFirstContent(page, { v: 2, analytics: 'denied', ads: 'granted', at: daysAgo(1) }),
  ).toEqual(['data-ads-allowed']);
});

for (const [name, stored] of [
  ['no choice', undefined],
  ['an analytics-only choice from before ads', { v: 1, analytics: 'granted', at: daysAgo(1) }],
  ['a choice over a year old', { v: 2, analytics: 'granted', ads: 'granted', at: daysAgo(367) }],
] as const) {
  test(`before first paint, ${name} asks for consent and allows no ad space`, async ({ page }) => {
    expect(await flagsAtFirstContent(page, stored)).toEqual(['data-consent-ask']);
  });
}

test('before first paint, a stored choice of no ads allows no ad space and does not ask', async ({
  page,
}) => {
  expect(
    await flagsAtFirstContent(page, { v: 2, analytics: 'granted', ads: 'denied', at: daysAgo(1) }),
  ).toEqual([]);
});

const layoutShift = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<number>((resolve) => {
        let total = 0;
        new PerformanceObserver((list) => {
          for (const entry of list.getEntries() as unknown as {
            value: number;
            hadRecentInput: boolean;
          }[]) {
            if (!entry.hadRecentInput) total += entry.value;
          }
        }).observe({ type: 'layout-shift', buffered: true });
        setTimeout(() => resolve(total), 500);
      }),
  );

for (const [name, stored] of [
  ['with no choice the Consent banner', undefined],
  ['with ads allowed the page', { v: 2, analytics: 'denied', ads: 'granted', at: daysAgo(1) }],
] as const) {
  test(`built with an AdSense client, ${name} passes axe and shifts no layout`, async ({
    page,
  }) => {
    await blockGameHosts({ page });
    await fakeAdsenseScript(page);
    await flagsAtFirstContent(page, stored);
    await settle(page);
    const banner = page.getByRole('region', { name: 'Cookie choices' });
    if (stored) await expect(banner).toBeHidden();
    else await expect(banner).toBeVisible();
    const { violations } = await new AxeBuilder({ page })
      .include(stored ? 'main' : 'section[aria-label="Cookie choices"]')
      .analyze();
    expect(violations).toEqual([]);
    expect(await layoutShift(page)).toBeLessThan(0.01);
  });
}

const banner = (page: Page) => page.getByRole('region', { name: 'Cookie choices' });
const legal = (page: Page) => page.getByRole('navigation', { name: 'Legal' });
const settings = (page: Page) => page.getByRole('dialog', { name: 'Cookie settings' });
const answer = (area: Locator, purpose: 'Ads' | 'Analytics', name: 'Allow' | 'No thanks') =>
  area.getByRole('group', { name: purpose }).getByRole('button', { name, exact: true });
const adsAllowed = (page: Page) =>
  page.evaluate(() => document.documentElement.hasAttribute('data-ads-allowed'));
const stored = (page: Page) =>
  page.evaluate(() => JSON.parse(localStorage.getItem('consent') ?? 'null') as unknown);
const openSettings = async (page: Page) => {
  await legal(page).getByRole('button', { name: 'Cookie settings' }).click();
  await expect(settings(page)).toBeVisible();
};

test.describe('the ads question', () => {
  test.beforeEach(blockGameHosts);

  test('a first visit asks about ads alone, with equal Allow and No thanks', async ({ page }) => {
    await page.goto('/');
    await expect(banner(page)).toBeVisible();
    await expect(banner(page)).toContainText(
      "We'd like to use ad cookies so Google can show the ads that keep every game free.",
    );
    await expect(banner(page).getByRole('link', { name: 'Privacy' })).toHaveAttribute(
      'href',
      '/privacy',
    );
    await expect(banner(page).getByRole('group')).toHaveCount(1);
    const [allow, no] = await Promise.all(
      (['Allow', 'No thanks'] as const).map((name) =>
        answer(banner(page), 'Ads', name).boundingBox(),
      ),
    );
    expect(allow?.height).toBe(no?.height);
    expect(allow?.width).toBeCloseTo(no?.width ?? 0, 0);
    await expect(banner(page).getByRole('button', { name: /\ball\b/i })).toHaveCount(0);
  });

  test('on a Game page the ads question sits in the page under the title', async ({ page }) => {
    await page.goto('/game/master-chess');
    await expect(banner(page)).toHaveCount(1);
    await expect(banner(page)).toBeVisible();
    expect(await banner(page).evaluate((section) => getComputedStyle(section).position)).toBe(
      'static',
    );
  });

  test('the ads question never covers the end of the page', async ({ page }) => {
    await page.goto('/');
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    const footer = await page.getByRole('contentinfo').boundingBox();
    const card = await banner(page).boundingBox();
    expect(footer ? footer.y + footer.height : Number.NaN).toBeLessThanOrEqual(
      card?.y ?? Number.NaN,
    );
  });

  test('"Allow" allows the ad spaces on the same page and asks no more', async ({ page }) => {
    await fakeAdsenseScript(page);
    await page.goto('/');
    await page.evaluate(() => {
      (window as unknown as Record<string, unknown>).sameDocument = true;
    });
    await answer(banner(page), 'Ads', 'Allow').click();
    await expect(banner(page)).toBeHidden();
    expect(await adsAllowed(page)).toBe(true);
    expect(await stored(page)).toMatchObject({ v: 2, ads: 'granted', analytics: 'denied' });
    expect(
      await page.evaluate(() => (window as unknown as Record<string, unknown>).sameDocument),
    ).toBe(true);

    await page.goto('/game/master-chess');
    await expect(banner(page)).toBeHidden();
    expect(await adsAllowed(page)).toBe(true);
  });

  test('"No thanks" loads nothing from Google and asks no more', async ({ page }) => {
    const traffic = await fakeAdsenseScript(page);
    await page.goto('/');
    await answer(banner(page), 'Ads', 'No thanks').click();
    await expect(banner(page)).toBeHidden();
    expect(await adsAllowed(page)).toBe(false);
    await settle(page);

    await page.goto('/game/master-chess');
    await expect(banner(page)).toBeHidden();
    await settle(page);
    expect(await adsAllowed(page)).toBe(false);
    expect(traffic).toEqual({ scriptLoads: [], blockedAdRequests: [] });
  });

  test('with Global Privacy Control on, no ads question, no ad spaces, and Right now says why', async ({
    page,
  }) => {
    await page.addInitScript(() =>
      Object.defineProperty(Navigator.prototype, 'globalPrivacyControl', { get: () => true }),
    );
    const traffic = await fakeAdsenseScript(page);
    await page.goto('/');
    await settle(page);
    await expect(banner(page)).toBeHidden();
    expect(await adsAllowed(page)).toBe(false);
    expect(traffic).toEqual({ scriptLoads: [], blockedAdRequests: [] });

    await openSettings(page);
    await expect(settings(page)).toContainText('Right now: Ads off');
    await expect(settings(page)).toContainText(
      'Your browser sends Global Privacy Control, so we treat that as “No thanks”.',
    );
    await expect(answer(settings(page), 'Ads', 'No thanks')).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });

  test('withdrawing in Cookie settings hides the ad spaces at once', async ({ page }) => {
    await page.goto('/');
    await answer(banner(page), 'Ads', 'Allow').click();
    expect(await adsAllowed(page)).toBe(true);

    await openSettings(page);
    await expect(settings(page)).toContainText('Right now: Ads on');
    await expect(settings(page)).toContainText('You chose “Allow” for ads on');
    await expect(answer(settings(page), 'Ads', 'Allow')).toHaveAttribute('aria-pressed', 'true');
    await answer(settings(page), 'Ads', 'No thanks').click();

    await expect(settings(page)).toContainText('Right now: Ads off');
    await expect(settings(page)).toContainText('You chose “No thanks” for ads on');
    await expect(answer(settings(page), 'Ads', 'No thanks')).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(await adsAllowed(page)).toBe(false);
    expect(await stored(page)).toMatchObject({ v: 2, ads: 'denied' });
  });

  test('answering ads in Cookie settings leaves analytics as chosen', async ({ page }) => {
    await page.addInitScript(() => {
      if (!localStorage.getItem('consent'))
        localStorage.setItem(
          'consent',
          JSON.stringify({
            v: 2,
            analytics: 'granted',
            ads: 'denied',
            at: new Date().toISOString(),
          }),
        );
    });
    await page.goto('/');
    await expect(banner(page)).toBeHidden();
    await openSettings(page);
    await answer(settings(page), 'Ads', 'Allow').click();
    await expect(settings(page)).toContainText('Right now: Ads on');
    expect(await stored(page)).toMatchObject({ v: 2, analytics: 'granted', ads: 'granted' });
    expect(await adsAllowed(page)).toBe(true);
  });

  test('the footer offers Cookie settings after Contact', async ({ page }) => {
    await page.goto('/');
    await expect(legal(page).getByRole('listitem')).toHaveText([
      'Privacy',
      'Terms',
      'Contact',
      'Cookie settings',
    ]);
  });

  for (const choice of ['Allow', 'No thanks'] as const) {
    test(`Cookie settings with ads ${choice === 'Allow' ? 'on' : 'off'} passes axe and works by keyboard`, async ({
      page,
    }) => {
      await page.goto('/');
      await answer(banner(page), 'Ads', choice).click();
      await legal(page).getByRole('button', { name: 'Cookie settings' }).focus();
      await page.keyboard.press('Enter');
      await expect(answer(settings(page), 'Ads', choice)).toHaveAttribute('aria-pressed', 'true');
      const { violations } = await new AxeBuilder({ page }).include('dialog[open]').analyze();
      expect(violations).toEqual([]);

      const other = choice === 'Allow' ? 'No thanks' : 'Allow';
      await answer(settings(page), 'Ads', other).focus();
      await page.keyboard.press('Enter');
      await expect(answer(settings(page), 'Ads', other)).toHaveAttribute('aria-pressed', 'true');
      expect(await adsAllowed(page)).toBe(other === 'Allow');
      await page.keyboard.press('Escape');
      await expect(settings(page)).toBeHidden();
    });
  }

  test('the privacy policy has an Advertising section, a new date and passes axe', async ({
    page,
  }) => {
    await page.goto('/privacy');
    await expect(page.getByText('Last updated December 23, 2026')).toBeVisible();
    const advertising = page.locator('section', {
      has: page.getByRole('heading', { name: 'Advertising', exact: true }),
    });
    await expect(advertising).toContainText(
      'Google AdSense shows ads on the Game page and the home page only after you choose “Allow” for ads',
    );
    await expect(
      advertising.getByRole('link', { name: /how Google uses cookies/ }),
    ).toHaveAttribute('href', 'https://policies.google.com/technologies/ads');
    const { violations } = await new AxeBuilder({ page }).include('main').analyze();
    expect(violations).toEqual([]);
  });
});
