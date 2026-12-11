import { expect, type Page, test } from '@playwright/test';
import { siteName } from '../lib/site';
import { tokenColour } from '../lib/tokens';
import { blockGameHosts } from './block-game-hosts';

type Manifest = { icons: { src: string; sizes: string; purpose?: string }[] };

test.beforeEach(blockGameHosts);

async function visitUnderServiceWorker(page: Page) {
  await page.goto('/');
  await page.waitForFunction(async () => {
    const { active } = await navigator.serviceWorker.ready;
    return active?.state === 'activated' && navigator.serviceWorker.controller !== null;
  });
}

test('the manifest names the site, lists its icons and takes its colours from the tokens', async ({
  page,
  request,
}) => {
  await page.goto('/');
  await expect(page.locator('link[rel="manifest"]')).toHaveAttribute(
    'href',
    '/manifest.webmanifest',
  );
  await expect(page.locator('link[rel="apple-touch-icon"]')).toHaveAttribute('sizes', '180x180');

  const response = await request.get('/manifest.webmanifest');
  expect(response.ok()).toBe(true);
  const manifest = (await response.json()) as Manifest;
  expect(manifest).toMatchObject({
    name: siteName,
    short_name: siteName,
    start_url: '/',
    display: 'standalone',
    theme_color: tokenColour('ground'),
    background_color: tokenColour('ground'),
  });
  expect(manifest.icons.map(({ sizes, purpose }) => `${sizes} ${purpose ?? 'any'}`)).toEqual([
    '192x192 any',
    '512x512 any',
    '512x512 maskable',
  ]);
  for (const { src } of manifest.icons) {
    const icon = await request.get(src);
    expect(icon.headers()['content-type']).toBe('image/png');
  }
});

test('the service worker is active after the first visit and stores no page or API answer', async ({
  page,
}) => {
  await visitUnderServiceWorker(page);
  await page.goto('/browse');
  await page.goto('/game/golf-orbit');
  await page.goto('/admin/games');
  await page.goto('/search?q=golf');
  await page.getByRole('link', { name: siteName }).first().click();
  await expect(page).toHaveURL('/');
  await page.evaluate(() =>
    Promise.all(['/v1/me', '/v1/games', '/v1/admin/me'].map((path) => fetch(path))),
  );

  const stored = await page.evaluate(async () => {
    const entries: { url: string; type: string }[] = [];
    for (const name of await caches.keys()) {
      const cache = await caches.open(name);
      for (const request of await cache.keys()) {
        const response = await cache.match(request);
        entries.push({ url: request.url, type: response?.headers.get('content-type') ?? '' });
      }
    }
    return entries;
  });
  const origin = new URL(page.url()).origin;
  const paths = stored.map(({ url }) => new URL(url).pathname);

  expect(stored.every(({ url }) => url.startsWith(origin))).toBe(true);
  expect(paths.some((path) => path.startsWith('/_next/static/'))).toBe(true);
  expect(paths.filter((path) => path.startsWith('/v1/') || path.startsWith('/admin'))).toEqual([]);
  expect(paths).toContain('/manifest.webmanifest');
  expect(paths).toContain('/icon/512');
  expect(
    stored.filter(({ type }) => type.includes('text/html')).map(({ url }) => new URL(url).pathname),
  ).toEqual(['/offline']);
  expect(
    stored.filter(
      ({ url, type }) =>
        /json|x-component/.test(type) && new URL(url).pathname !== '/manifest.webmanifest',
    ),
  ).toEqual([]);
});

test('with the network cut a page shows the offline page, which reloads when back online', async ({
  page,
  context,
}) => {
  await visitUnderServiceWorker(page);
  await page.evaluate(() =>
    localStorage.setItem(
      'recent-games',
      JSON.stringify([
        { slug: 'golf-orbit', title: 'Golf Orbit', thumbnailUrl: 'https://example.com/a.png' },
      ]),
    ),
  );

  await context.setOffline(true);
  await page.goto('/browse');
  await expect(page.getByRole('heading', { level: 1, name: "You're offline" })).toBeVisible();
  await expect(page).toHaveURL('/browse');
  await expect(page.getByRole('region', { name: 'Recently played' }).getByRole('link')).toHaveText([
    'Golf Orbit',
  ]);

  await context.setOffline(false);
  await expect(page.getByRole('heading', { level: 1, name: 'All games' })).toBeVisible({
    timeout: 15_000,
  });
});

test('a server error reaches the page unchanged through the service worker', async ({
  page,
  context,
}) => {
  await visitUnderServiceWorker(page);
  await context.route('**/browse', (route) =>
    route.fulfill({ status: 500, contentType: 'text/html', body: '<h1>Server broke</h1>' }),
  );

  const response = await page.goto('/browse');
  expect(response?.status()).toBe(500);
  expect(response?.fromServiceWorker()).toBe(true);
  await expect(page.getByRole('heading', { name: 'Server broke' })).toBeVisible();
});
