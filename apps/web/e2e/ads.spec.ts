import AxeBuilder from '@axe-core/playwright';
import { expect, type Locator, type Page, type Response, test } from '@playwright/test';
import { adsMarker } from '../components/ads/ads-marker';
import { adBreakpoints, adSizes } from '../lib/ad-sizes';
import { blockGameHosts, gameHosts } from './block-game-hosts';
import { type AdsenseTraffic, fakeAdsenseScript } from './fake-adsense';
import { settle } from './fake-ga4';
import { makeRoom } from './room-steps';
import { comparable } from './same-html';
import { apiBaseUrl } from './site';
import { playThenLeaveFullscreen } from './what-next';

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
  await fakeAdsenseScript(page);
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

const grantedAds = { v: 2, analytics: 'denied', ads: 'granted', at: daysAgo(1) };
const deniedAds = { v: 2, analytics: 'granted', ads: 'denied', at: daysAgo(1) };
const breakpointMinimums = { phone: 0, md: 768, lg: 1024, xl: 1280 } as const;

const box = async (locator: Locator) => {
  const found = await locator.boundingBox();
  if (!found) throw new Error('not rendered');
  return found;
};

const breakpointAt = (viewportWidth: number) =>
  [...adBreakpoints].reverse().find((name) => viewportWidth >= breakpointMinimums[name]) ?? 'phone';

const homeRowSize = (page: Page) => {
  const size = adSizes['home-row'][breakpointAt(page.viewportSize()?.width ?? 0)];
  if (size === 'none') throw new Error('home-row shows at every breakpoint');
  return size;
};

const homeSpaceCount = 2;
const adSpaces = (page: Page) => page.getByRole('complementary', { name: /advertisement/i });
const adMarkup = (page: Page) => page.locator('aside:has(ins.adsbygoogle)');

async function openAdsPage(
  page: Page,
  {
    stored,
    fill,
    privacySignal = false,
    path = '/',
  }: { stored?: object; fill?: 'none'; privacySignal?: boolean; path?: string } = {},
): Promise<AdsenseTraffic> {
  await page.route(gameHosts, (route) => route.abort());
  const traffic = await fakeAdsenseScript(page);
  await page.addInitScript(
    ({ record, noFill, gpc }) => {
      if (record) localStorage.setItem('consent', JSON.stringify(record));
      if (noFill) {
        document.addEventListener('DOMContentLoaded', () => {
          document.documentElement.dataset.fakeAdsenseFill = 'none';
        });
      }
      if (gpc)
        Object.defineProperty(Navigator.prototype, 'globalPrivacyControl', { get: () => true });
    },
    { record: stored, noFill: fill === 'none', gpc: privacySignal },
  );
  await page.goto(path);
  return traffic;
}

const expectHomeSpaces = async (page: Page, status: 'filled' | 'unfilled') => {
  await expect(adSpaces(page)).toHaveCount(homeSpaceCount);
  for (const space of await adSpaces(page).all()) {
    await expect(space.getByText('Ads help keep every game free')).toBeVisible();
    await expect(space.locator('ins')).toHaveAttribute('data-ad-status', status);
    expect(await cssSize(space.locator('ins'))).toEqual(homeRowSize(page));
  }
};

const pushCount = (page: Page) =>
  page.evaluate(() => (window as unknown as { adsbygoogle?: unknown[] }).adsbygoogle?.length ?? 0);

const withdrawAds = (page: Page) =>
  page.evaluate(
    (record) => {
      localStorage.setItem('consent', JSON.stringify(record));
      document.documentElement.removeAttribute('data-ads-allowed');
      window.dispatchEvent(new Event('consentchange'));
    },
    { ...deniedAds, at: new Date().toISOString() },
  );

const backToGames = (page: Page) => page.getByRole('link', { name: 'Back to games' }).click();

test('before an answer, the home spaces are hidden and no AdSense request is made', async ({
  page,
}) => {
  const traffic = await openAdsPage(page);
  await settle(page);

  await expect(adSpaces(page)).toHaveCount(0);
  await expect(adMarkup(page)).toHaveCount(homeSpaceCount);
  expect(traffic.scriptLoads).toEqual([]);
  expect(traffic.blockedAdRequests).toEqual([]);
});

for (const [name, options] of [
  ['a stored choice of no ads', { stored: deniedAds }],
  ['Global Privacy Control', { privacySignal: true }],
] as const) {
  test(`with ${name}, the home spaces stay hidden and no AdSense request is made`, async ({
    page,
  }) => {
    const traffic = await openAdsPage(page, options);
    await settle(page);

    await expect(adSpaces(page)).toHaveCount(0);
    expect(traffic.scriptLoads).toEqual([]);
    expect(traffic.blockedAdRequests).toEqual([]);
  });
}

test('with ads allowed, the home spaces show in the first paint at their size and the fake fills each once', async ({
  page,
}) => {
  await page.addInitScript(() => {
    new MutationObserver((_, observer) => {
      const space = document.querySelector('aside:has(ins.adsbygoogle)');
      if (!space) return;
      observer.disconnect();
      (window as unknown as { shownAtFirstSpace: boolean }).shownAtFirstSpace =
        document.documentElement.hasAttribute('data-ads-allowed');
    }).observe(document, { childList: true, subtree: true });
  });
  const traffic = await openAdsPage(page, { stored: grantedAds });
  expect(
    await page.evaluate(
      () => (window as unknown as { shownAtFirstSpace?: boolean }).shownAtFirstSpace,
    ),
  ).toBe(true);

  await expectHomeSpaces(page, 'filled');
  await settle(page);
  expect(await pushCount(page)).toBe(homeSpaceCount);
  expect(traffic.scriptLoads).toEqual([
    'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-0000000000000000',
  ]);
  expect(await page.locator('script[src*="adsbygoogle.js"]').getAttribute('crossorigin')).toBe(
    'anonymous',
  );
  expect(traffic.blockedAdRequests).toEqual([]);
});

test('an unfilled home space keeps its size', async ({ page }) => {
  await openAdsPage(page, { stored: grantedAds, fill: 'none' });

  await expectHomeSpaces(page, 'unfilled');
  for (const ins of await adSpaces(page).locator('ins').all()) await expect(ins).toHaveText('');
});

test('withdrawing ads hides the spaces and no new push happens, even after a client navigation', async ({
  page,
}) => {
  const traffic = await openAdsPage(page, { stored: grantedAds, path: '/game/master-chess' });
  await expect(adSpaces(page).first().locator('ins')).toHaveAttribute('data-ad-status', 'filled');
  await settle(page);
  const pushed = await pushCount(page);

  await withdrawAds(page);
  await expect(adSpaces(page)).toHaveCount(0);
  await backToGames(page);
  await expect(page).toHaveURL('/');
  await settle(page);

  await expect(adSpaces(page)).toHaveCount(0);
  expect(await pushCount(page)).toBe(pushed);
  expect(traffic.scriptLoads).toHaveLength(1);
});

test('allowing ads on the home page shows the spaces and starts the loader', async ({ page }) => {
  const traffic = await openAdsPage(page, { stored: deniedAds });
  await settle(page);
  expect(traffic.scriptLoads).toEqual([]);

  await page.evaluate(
    (record) => {
      localStorage.setItem('consent', JSON.stringify(record));
      document.documentElement.setAttribute('data-ads-allowed', '');
      window.dispatchEvent(new Event('consentchange'));
    },
    { ...grantedAds, at: new Date().toISOString() },
  );

  await expectHomeSpaces(page, 'filled');
  expect(traffic.scriptLoads).toHaveLength(1);
});

test('home spaces mounted by a client navigation from a Game page push once each', async ({
  page,
}) => {
  const traffic = await openAdsPage(page, { stored: grantedAds, path: '/game/master-chess' });
  for (const ins of await adSpaces(page).locator('ins').all())
    await expect(ins).toHaveAttribute('data-ad-status', 'filled');
  await settle(page);
  const gameSpaces = await pushCount(page);
  expect(gameSpaces).toBeGreaterThan(0);

  await backToGames(page);
  await expect(page).toHaveURL('/');
  await expectHomeSpaces(page, 'filled');
  await settle(page);
  expect(await pushCount(page)).toBe(gameSpaces + homeSpaceCount);
  expect(traffic.scriptLoads).toHaveLength(1);
});

const homeSpaceCaps = { 390: 2, 1440: 3 } as const;

for (const width of [390, 1440] as const) {
  for (const fill of [undefined, 'none'] as const) {
    const status = fill ? 'unfilled' : 'filled';

    test(`at ${width} px, ${status} home spaces shift no layout through load, fill and a scroll to the bottom`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 900 });
      await openAdsPage(page, { stored: grantedAds, fill });
      await expectHomeSpaces(page, status);
      await page.evaluate(async () => {
        for (let y = 0; y < document.body.scrollHeight; y += innerHeight / 2) {
          window.scrollTo(0, y);
          await new Promise((resolve) => setTimeout(resolve, 50));
        }
        window.scrollTo(0, document.body.scrollHeight);
      });
      expect(await layoutShift(page)).toBeLessThan(0.1);
    });

    test(`at ${width} px, the home page passes axe with its spaces ${status}`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await openAdsPage(page, { stored: grantedAds, fill });
      await expectHomeSpaces(page, status);
      const { violations } = await new AxeBuilder({ page }).include('main').analyze();
      expect(violations).toEqual([]);
    });
  }

  test(`at ${width} px, the home page passes axe with the spaces hidden`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await openAdsPage(page, { stored: deniedAds });
    await settle(page);
    await expect(adSpaces(page)).toHaveCount(0);
    const { violations } = await new AxeBuilder({ page }).include('main').analyze();
    expect(violations).toEqual([]);
  });

  test(`at ${width} px, the home spaces sit between whole sections after New this week and Two players, never above Today’s pick, within the cap`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await openAdsPage(page, { stored: grantedAds });
    await expectHomeSpaces(page, 'filled');
    expect(await adSpaces(page).count()).toBeLessThanOrEqual(homeSpaceCaps[width]);

    const pick = await box(page.getByRole('region', { name: 'Today’s pick' }));
    const places = await adSpaces(page).evaluateAll((spaces) =>
      spaces.map((space) => ({
        inSection: Boolean(space.parentElement?.closest('section, nav, [role="region"]')),
        inPageContainer: space.parentElement?.classList.contains('page-container') ?? false,
        after: space.previousElementSibling?.querySelector('h2')?.id ?? null,
      })),
    );
    expect(places).toEqual([
      { inSection: false, inPageContainer: true, after: 'new-this-week' },
      { inSection: false, inPageContainer: true, after: 'two-players' },
    ]);
    for (const space of await adSpaces(page).all())
      expect((await box(space)).y).toBeGreaterThanOrEqual(pick.y + pick.height);
  });
}

const gamePage = '/game/master-chess';
const belowTheGame = (page: Page) =>
  page.getByRole('complementary', { name: 'Advertisement below the game' });
const besideTheGame = (page: Page) =>
  page.getByRole('complementary', { name: 'Advertisement beside the game' });
const gameFrame = 'iframe[title="Play Master Chess"]';
const gameSpaces = { 390: ['game-below'], 1440: ['game-below', 'game-side'] } as const;

async function openGamePage(page: Page, width: 390 | 1440, fill?: 'none') {
  await page.setViewportSize({ width, height: 900 });
  const traffic = await openAdsPage(page, { stored: grantedAds, fill, path: gamePage });
  for (const ins of await adSpaces(page).locator('ins').all())
    await expect(ins).toHaveAttribute('data-ad-status', fill === 'none' ? 'unfilled' : 'filled');
  return traffic;
}

for (const width of [390, 1440] as const) {
  const breakpoint = width === 390 ? 'phone' : 'xl';
  for (const fill of [undefined, 'none'] as const) {
    test(`at ${width} px, with ads allowed, the Game page shows its ${gameSpaces[width].join(' and ')} spaces ${fill ? 'unfilled at their size' : 'filled'}`, async ({
      page,
    }) => {
      const traffic = await openGamePage(page, width, fill);

      await expect(adSpaces(page)).toHaveCount(gameSpaces[width].length);
      for (const placement of gameSpaces[width]) {
        const space = placement === 'game-below' ? belowTheGame(page) : besideTheGame(page);
        const size = adSizes[placement][breakpoint];
        await expect(space.getByText('Ads help keep every game free')).toBeVisible();
        expect(await cssSize(space.locator('ins'))).toEqual(size);
        if (fill) await expect(space.locator('ins')).toHaveText('');
      }
      expect(traffic.scriptLoads).toHaveLength(1);
    });

    test(`at ${width} px, ${fill ? 'unfilled' : 'filled'} Game page spaces shift no layout through load, fill, Play and scroll`, async ({
      page,
    }) => {
      await openGamePage(page, width, fill);
      await playThenLeaveFullscreen(page);
      await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
      expect(await layoutShift(page)).toBeLessThan(0.1);
    });

    test(`at ${width} px, the Game page passes axe with its spaces ${fill ? 'unfilled' : 'filled'}`, async ({
      page,
    }) => {
      await openGamePage(page, width, fill);
      const { violations } = await new AxeBuilder({ page })
        .include('main')
        .exclude(gameFrame)
        .analyze();
      expect(violations).toEqual([]);
    });
  }

  test(`at ${width} px, the Game page passes axe with the spaces hidden`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await openAdsPage(page, { stored: deniedAds, path: gamePage });
    await settle(page);
    await expect(adSpaces(page)).toHaveCount(0);
    const { violations } = await new AxeBuilder({ page })
      .include('main')
      .exclude(gameFrame)
      .analyze();
    expect(violations).toEqual([]);
  });
}

test('on a phone, the Game page space sits below the game and Play next, before More games like this', async ({
  page,
}) => {
  await openGamePage(page, 390);
  const space = await box(belowTheGame(page));
  const stage = await box(page.getByTitle('Play Master Chess'));
  const play = await box(page.getByRole('button', { name: 'Play fullscreen' }).first());
  const playNext = await box(page.getByRole('region', { name: 'Play next' }));
  const moreLikeThis = await box(page.getByRole('region', { name: 'More games like this' }));

  expect(space.y).toBeGreaterThanOrEqual(stage.y + stage.height);
  expect(space.y).toBeGreaterThanOrEqual(play.y + play.height);
  expect(space.y).toBeGreaterThanOrEqual(playNext.y + playNext.height);
  expect(moreLikeThis.y).toBeGreaterThanOrEqual(space.y + space.height);
});

test('at 1440 px, the tall space sits under Play next in a column of at least 300 px, and nothing overlaps the game', async ({
  page,
}) => {
  await openGamePage(page, 1440);
  const below = await box(belowTheGame(page));
  const beside = await box(besideTheGame(page));
  const stage = await box(page.getByTitle('Play Master Chess'));
  const playNext = await box(page.getByRole('region', { name: 'Play next' }));
  const title = await box(page.getByRole('heading', { level: 1 }));
  const moreLikeThis = await box(page.getByRole('region', { name: 'More games like this' }));

  expect(playNext.width).toBeGreaterThanOrEqual(300);
  expect(playNext.y).toBeLessThan(stage.y + stage.height / 2);
  expect(beside.x).toBeGreaterThanOrEqual(stage.x + stage.width);
  expect(beside.y).toBeGreaterThanOrEqual(playNext.y + playNext.height);
  expect(beside.x + beside.width).toBeLessThanOrEqual(playNext.x + playNext.width + 1);
  expect(below.y).toBeGreaterThanOrEqual(title.y + title.height);
  expect(below.x + below.width).toBeLessThanOrEqual(stage.x + stage.width + 1);
  expect(moreLikeThis.y).toBeGreaterThanOrEqual(below.y + below.height);
  expect(moreLikeThis.x + moreLikeThis.width).toBeLessThanOrEqual(beside.x);
});

for (const width of [390, 1440] as const) {
  test(`at ${width} px, Back to game and the fullscreen controls stay above every Game page space`, async ({
    page,
  }) => {
    await openGamePage(page, width);
    for (const space of await adSpaces(page).all()) {
      await space.evaluate((element) => element.scrollIntoView({ block: 'start' }));
      const back = page.getByRole('button', { name: 'Back to game' });
      await expect(back).toBeVisible();
      const { x, y, width: w, height: h } = await box(back);
      expect(
        await page.evaluate(
          ([px, py]) => document.elementFromPoint(px ?? 0, py ?? 0)?.closest('button')?.textContent,
          [x + w / 2, y + h / 2],
        ),
      ).toContain('Back to game');
    }
    await page.evaluate(() => window.scrollTo(0, 0));
    await page
      .getByRole('button', { name: /^(Play fullscreen|Fullscreen)$/ })
      .first()
      .click();
    const exit = page.getByRole('button', { name: 'Exit fullscreen' });
    await expect(exit).toBeVisible();
    expect(
      await page.evaluate(() =>
        [...document.querySelectorAll('aside[aria-label^="Advertisement"]')].some((space) => {
          const { x, y, width: w, height: h } = space.getBoundingClientRect();
          const hit = document.elementFromPoint(
            Math.min(Math.max(x + w / 2, 0), innerWidth - 1),
            Math.min(Math.max(y + h / 2, 0), innerHeight - 1),
          );
          return space.contains(hit);
        }),
      ),
    ).toBe(false);
  });
}

test('Challenge link and friend room pages reuse the Game page with no ad space and no ad script', async ({
  page,
  request,
}) => {
  const response = await request.post(`${apiBaseUrl}/v1/challenges`, {
    data: { gameSlug: 'master-chess', messageKey: 'play-with-me' },
    headers: { 'x-forwarded-for': `198.51.100.${Math.floor(Math.random() * 250)}` },
  });
  const { code } = ((await response.json()) as { data: { code: string } }).data;
  const traffic = await openAdsPage(page, { stored: grantedAds, path: `/c/${code}` });
  await settle(page);
  await expect(page.getByTitle('Play Master Chess')).toBeAttached();
  expect(await page.locator('aside[aria-label^="Advertisement"]').count()).toBe(0);

  expect(traffic.scriptLoads).toEqual([]);

  const room = await makeRoom(page, request);
  const scriptLoads = traffic.scriptLoads.length;
  await page.goto(`/r/${room}`);
  await settle(page);
  await expect(page.getByTitle('Play Golf Orbit')).toBeAttached();
  expect(await page.locator('aside[aria-label^="Advertisement"]').count()).toBe(0);
  expect(await page.locator('script[src*="adsbygoogle"]').count()).toBe(0);
  expect(traffic.scriptLoads).toHaveLength(scriptLoads);
  expect(traffic.blockedAdRequests).toEqual([]);
});

async function firstLoadScripts(page: Page, path: string): Promise<string[]> {
  const bodies: Promise<string>[] = [];
  const collect = (response: {
    request(): { resourceType(): string };
    text(): Promise<string>;
  }) => {
    if (response.request().resourceType() === 'script') bodies.push(response.text());
  };
  page.on('response', collect);
  await page.goto(path, { waitUntil: 'load' });
  page.off('response', collect);
  return Promise.all(bodies);
}

for (const path of ['/', '/game/master-chess']) {
  test(`${path} loads no ad loader code in its first load`, async ({ page }) => {
    await page.route(gameHosts, (route) => route.abort());
    await fakeAdsenseScript(page);
    await page.addInitScript(
      (record) => localStorage.setItem('consent', JSON.stringify(record)),
      grantedAds,
    );
    const scripts = await firstLoadScripts(page, path);

    expect(scripts.length).toBeGreaterThan(0);
    for (const script of scripts) expect(script).not.toContain(adsMarker);
  });
}

test('the home page loads the ad loader code after its first load', async ({ page }) => {
  const scripts: Promise<string>[] = [];
  const collect = (response: Response) => {
    if (response.request().resourceType() === 'script') scripts.push(response.text());
  };
  page.on('response', collect);
  const traffic = await openAdsPage(page, { stored: grantedAds });
  await expect.poll(() => traffic.scriptLoads.length).toBe(1);
  page.off('response', collect);

  expect((await Promise.all(scripts)).some((script) => script.includes(adsMarker))).toBe(true);
});

const banner = (page: Page) => page.getByRole('region', { name: 'Cookie choices' });
const legal = (page: Page) => page.getByRole('navigation', { name: 'Legal' });
const settings = (page: Page) => page.getByRole('dialog', { name: 'Cookie settings' });
const answer = (area: Locator, purpose: 'Ads' | 'Analytics', name: 'Allow' | 'No thanks') =>
  area.getByRole('group', { name: purpose }).getByRole('button', { name, exact: true });
const adsAllowed = (page: Page) =>
  page.evaluate(() => document.documentElement.hasAttribute('data-ads-allowed'));
const stored = (page: Page) =>
  page.evaluate(() => JSON.parse(localStorage.getItem('consent') ?? 'null') as unknown);
const optOutLink = 'Do Not Sell or Share My Personal Information';
const openSettings = async (page: Page) => {
  await legal(page).getByRole('button', { name: 'Cookie settings' }).click();
  await expect(settings(page)).toBeVisible();
};

test.describe('the ads question', () => {
  test.beforeEach(async ({ page }) => {
    await blockGameHosts({ page });
    await fakeAdsenseScript(page);
  });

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
    await expect(belowTheGame(page).locator('ins')).toHaveAttribute('data-ad-status', 'filled');
  });

  test('"Allow" on a Game page shows its spaces and the fake fills them', async ({ page }) => {
    const traffic = await fakeAdsenseScript(page);
    await page.goto('/game/master-chess');
    await settle(page);
    await expect(adSpaces(page)).toHaveCount(0);
    expect(traffic.scriptLoads).toEqual([]);

    await answer(banner(page), 'Ads', 'Allow').click();

    await expect(banner(page)).toBeHidden();
    await expect(belowTheGame(page)).toBeVisible();
    for (const ins of await adSpaces(page).locator('ins').all())
      await expect(ins).toHaveAttribute('data-ad-status', 'filled');
    expect(traffic.scriptLoads).toHaveLength(1);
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
    await fakeAdsenseScript(page);
    await page.goto('/game/master-chess');
    await answer(banner(page), 'Ads', 'Allow').click();
    expect(await adsAllowed(page)).toBe(true);
    await expect(belowTheGame(page).locator('ins')).toHaveAttribute('data-ad-status', 'filled');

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
    await expect(adSpaces(page)).toHaveCount(0);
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

  test('the footer offers Cookie settings and the opt-out link after Contact', async ({ page }) => {
    await page.goto('/');
    await expect(legal(page).getByRole('listitem')).toHaveText([
      'Privacy',
      'Terms',
      'Contact',
      'Cookie settings',
      optOutLink,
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
    await expect(page.getByText('Last updated December 25, 2026')).toBeVisible();
    const advertising = page.locator('section', {
      has: page.getByRole('heading', { name: 'Advertising', exact: true }),
    });
    await expect(advertising).toContainText('ads show only after you choose “Allow” for ads');
    await expect(advertising).toContainText('ads show unless you opt out');
    await expect(advertising).toContainText('non-personalised');
    await expect(
      advertising.getByRole('link', { name: /how Google uses cookies/ }),
    ).toHaveAttribute('href', 'https://policies.google.com/technologies/ads');
    const { violations } = await new AxeBuilder({ page }).include('main').analyze();
    expect(violations).toEqual([]);
  });
});

const visitFrom = (page: Page, country: string) =>
  page.route('**/api/ads-region', (route) =>
    route.continue({ headers: { ...route.request().headers(), 'cf-ipcountry': country } }),
  );
const slotMarks = (page: Page, name: string) =>
  adSpaces(page)
    .locator('ins')
    .evaluateAll((slots, attribute) => slots.map((slot) => slot.getAttribute(attribute)), name);
const noAdTraffic = { scriptLoads: [], blockedAdRequests: [] };

test('the region answer comes from the CDN country header, is never cached and never names the country', async ({
  request,
}) => {
  for (const [country, region] of [
    ['US', 'default'],
    ['DE', 'ask'],
    ['GB', 'ask'],
    ['CH', 'ask'],
    ['XX', 'ask'],
  ] as const) {
    const answer = await request.get('/api/ads-region', { headers: { 'cf-ipcountry': country } });
    expect(answer.headers()['cache-control']).toBe('private, no-store');
    expect(await answer.json(), country).toEqual({ region });
  }
  expect(await (await request.get('/api/ads-region')).json()).toEqual({ region: 'ask' });
});

test('the page HTML is the same for a visitor from the US and one from Germany', async ({
  request,
}) => {
  const from = async (country: string) =>
    comparable(await (await request.get('/', { headers: { 'cf-ipcountry': country } })).text());
  expect(await from('US')).toEqual(await from('DE'));
});

test.describe('a visitor whose time zone is in the US', () => {
  test.use({ timezoneId: 'America/New_York' });

  for (const path of ['/', gamePage]) {
    test(`on a first visit from the US, ${path} shows non-personalised ads with no question and no layout shift`, async ({
      page,
    }) => {
      await visitFrom(page, 'US');
      const traffic = await openAdsPage(page, { path });
      await expect(adSpaces(page).first()).toBeVisible();
      for (const ins of await adSpaces(page).locator('ins').all())
        await expect(ins).toHaveAttribute('data-ad-status', 'filled');
      expect(new Set(await slotMarks(page, 'data-fake-non-personalized'))).toEqual(
        new Set(['true']),
      );
      await expect(banner(page)).toBeHidden();
      expect(traffic.scriptLoads).toHaveLength(1);
      expect(await layoutShift(page)).toBeLessThan(0.01);
    });
  }

  test('no ad script loads before the region is confirmed', async ({ page }) => {
    let release = () => {};
    const held = new Promise<void>((resolve) => (release = resolve));
    await page.route('**/api/ads-region', async (route) => {
      await held;
      await route.fulfill({ json: { region: 'default' } });
    });
    const traffic = await openAdsPage(page);
    await settle(page);
    expect(traffic).toEqual(noAdTraffic);
    release();
    await expectHomeSpaces(page, 'filled');
  });

  test('a first visit from Germany loads no ad script, shifts nothing, and is asked on the next page', async ({
    page,
  }) => {
    await visitFrom(page, 'DE');
    const traffic = await openAdsPage(page);
    await settle(page);
    expect(traffic).toEqual(noAdTraffic);
    expect(await layoutShift(page)).toBeLessThan(0.01);
    await expect(page.locator('html')).toHaveAttribute('data-ads-default');
    await openSettings(page);
    await expect(settings(page)).toContainText('Right now: Ads off');

    await page.reload();
    await expect(banner(page)).toBeVisible();
    await expect(adSpaces(page)).toHaveCount(0);
    await settle(page);
    expect(traffic).toEqual(noAdTraffic);
  });

  test('when the region call fails, no ad script loads', async ({ page }) => {
    await page.route('**/api/ads-region', (route) => route.abort());
    const traffic = await openAdsPage(page);
    await settle(page);
    expect(traffic).toEqual(noAdTraffic);
  });

  for (const [name, options] of [
    ['Global Privacy Control', { privacySignal: true }],
    ['Global Privacy Control after an earlier Allow', { privacySignal: true, stored: grantedAds }],
    ['an opt-out', { stored: deniedAds }],
    ['an opt-out from two years ago', { stored: { ...deniedAds, at: daysAgo(730) } }],
  ] as const) {
    test(`from the US with ${name}, no ad space shows and nothing is asked of Google`, async ({
      page,
    }) => {
      await visitFrom(page, 'US');
      const traffic = await openAdsPage(page, options);
      await settle(page);
      await expect(adSpaces(page)).toHaveCount(0);
      expect(traffic).toEqual(noAdTraffic);
    });
  }

  test('the opt-out link removes the ad spaces at once, confirms it and lasts', async ({
    page,
  }) => {
    await visitFrom(page, 'US');
    const traffic = await openAdsPage(page);
    await expectHomeSpaces(page, 'filled');

    await legal(page).getByRole('button', { name: optOutLink }).click();
    await expect(adSpaces(page)).toHaveCount(0);
    await expect(settings(page)).toContainText('Right now: Ads off');
    await expect(settings(page)).toContainText('Opt-out request honored.');
    const { violations } = await new AxeBuilder({ page }).include('dialog[open]').analyze();
    expect(violations).toEqual([]);

    await page.reload();
    await settle(page);
    await expect(adSpaces(page)).toHaveCount(0);
    expect(traffic.scriptLoads).toHaveLength(1);
  });

  test('Cookie settings says ads show by default and takes a no', async ({ page }) => {
    await visitFrom(page, 'US');
    await openAdsPage(page);
    await expectHomeSpaces(page, 'filled');
    await openSettings(page);
    await expect(settings(page)).toContainText('Right now: Ads on');
    await expect(settings(page)).toContainText('Ads show here unless you say no.');
    await answer(settings(page), 'Ads', 'No thanks').click();
    await expect(adSpaces(page)).toHaveCount(0);
  });
});

test.describe('a visitor whose time zone is in Europe', () => {
  test.use({ timezoneId: 'Europe/Paris' });

  test('from the US, is asked on the first page and sees ads by default from the next one', async ({
    page,
  }) => {
    await visitFrom(page, 'US');
    const traffic = await openAdsPage(page);
    await expect(banner(page)).toBeVisible();
    await settle(page);
    await expect(adSpaces(page)).toHaveCount(0);
    expect(traffic).toEqual(noAdTraffic);

    await page.reload();
    await expectHomeSpaces(page, 'filled');
    await expect(banner(page)).toBeHidden();
  });

  test('from Germany, sees no ad until "Allow"', async ({ page }) => {
    await visitFrom(page, 'DE');
    const traffic = await openAdsPage(page);
    await settle(page);
    await expect(adSpaces(page)).toHaveCount(0);
    expect(traffic).toEqual(noAdTraffic);
    await answer(banner(page), 'Ads', 'Allow').click();
    await expectHomeSpaces(page, 'filled');
  });
});
