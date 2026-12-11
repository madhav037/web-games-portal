import { type BrowserContext, expect, type Page } from '@playwright/test';

const gtagUrl = /^https:\/\/www\.googletagmanager\.com\/gtag\/js\?/;
const collectUrl = /^https:\/\/([a-z0-9-]+\.)*(google-analytics\.com|analytics\.google\.com)\//;
const googleHost =
  /(^|\.)(google(-analytics|tagmanager|apis|syndication)?|gstatic|doubleclick)\.[a-z.]+$/;

const fakeGtag = `(() => {
  let id;
  const send = (params) => {
    if (window['ga-disable-' + id] === true) return;
    const hit = new URLSearchParams({ v: '2', en: 'page_view', dl: params.page_location ?? location.href, dt: params.page_title ?? document.title, dr: params.page_referrer ?? document.referrer });
    fetch('https://region1.google-analytics.com/g/collect?' + hit, { method: 'POST', keepalive: true });
  };
  const run = (entry) => {
    if (Object.prototype.toString.call(entry) !== '[object Arguments]') return;
    if (entry[0] === 'config') id = entry[1];
    if (entry[0] === 'config' && entry[2]?.send_page_view !== false) send({});
    if (entry[0] === 'event' && entry[1] === 'page_view') send(entry[2] ?? {});
  };
  const layer = (window.dataLayer ??= []);
  layer.forEach(run);
  const push = layer.push.bind(layer);
  layer.push = (...entries) => { entries.forEach(run); return push(...entries); };
})();`;

export type Ga4Traffic = { googleRequests: string[]; gtagLoads: string[]; pageViews: URL[] };

export async function fakeGa4(page: Page): Promise<Ga4Traffic> {
  const traffic: Ga4Traffic = { googleRequests: [], gtagLoads: [], pageViews: [] };
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (googleHost.test(url.hostname)) traffic.googleRequests.push(url.href);
    if (gtagUrl.test(url.href)) traffic.gtagLoads.push(url.href);
    if (collectUrl.test(url.href) && url.searchParams.get('en') === 'page_view') {
      traffic.pageViews.push(url);
    }
  });
  await page.route(gtagUrl, (route) =>
    route.fulfill({ contentType: 'text/javascript', body: fakeGtag }),
  );
  await page.route(collectUrl, (route) => route.fulfill({ status: 204 }));
  return traffic;
}

export async function settle(page: Page): Promise<void> {
  await page.waitForLoadState('load');
  await page.evaluate(
    () => new Promise((resolve) => requestIdleCallback(() => setTimeout(resolve, 1000))),
  );
}

export async function expectOnePageView(traffic: Ga4Traffic, path: string): Promise<URL> {
  await expect.poll(() => traffic.pageViews.length).toBe(1);
  const [hit] = traffic.pageViews;
  const location = new URL(hit?.searchParams.get('dl') ?? '');
  expect(location.pathname).toBe(path);
  expect(location.search).toBe('');
  expect(location.hash).toBe('');
  return location;
}

export async function allowAnalytics(context: BrowserContext): Promise<void> {
  await context.addInitScript(() =>
    localStorage.setItem(
      'consent',
      JSON.stringify({ v: 1, analytics: 'granted', at: new Date().toISOString() }),
    ),
  );
}

export async function expectPageView(
  page: Page,
  traffic: Ga4Traffic,
  count: number,
  path: string,
): Promise<void> {
  await expect.poll(() => traffic.pageViews.length).toBe(count);
  const hit = traffic.pageViews[count - 1];
  const location = new URL(hit?.searchParams.get('dl') ?? '');
  expect(location.origin + location.pathname).toBe(new URL(path, page.url()).href);
  expect(location.search).toBe('');
  expect(hit?.searchParams.get('dt')).toBe(await page.title());
}
