import { expect, type Page, test } from '@playwright/test';
import { blockGameHosts } from './block-game-hosts';

test.beforeEach(blockGameHosts);

const content = (page: Page, selector: string) =>
  page
    .locator(selector)
    .first()
    .getAttribute(selector.startsWith('link') ? 'href' : 'content');

const pages = [
  { visit: '/', canonical: '/' },
  { visit: '/game/master-chess', canonical: '/game/master-chess' },
  { visit: '/category/puzzle?page=2', canonical: '/category/puzzle' },
  { visit: '/tag/relaxing?page=2', canonical: '/tag/relaxing' },
  { visit: '/browse?page=2', canonical: '/browse' },
  { visit: '/two-player?page=2', canonical: '/two-player' },
  { visit: '/games-like/tile-valley', canonical: '/games-like/tile-valley' },
];

for (const { visit, canonical } of pages) {
  test(`${visit} states its own title, description, canonical URL and preview cards on the site address`, async ({
    page,
    baseURL,
  }) => {
    const expected = new URL(canonical, baseURL).href.replace(/\/$/, '');

    await page.goto(visit);

    await expect(page).toHaveTitle(/Playnest/);
    expect(await content(page, 'meta[name="description"]')).toBeTruthy();
    expect(await content(page, 'link[rel="canonical"]')).toBe(expected);
    expect(await content(page, 'meta[property="og:url"]')).toBe(expected);
    expect(await content(page, 'meta[property="og:title"]')).toBe(await page.title());
    expect(await content(page, 'meta[name="twitter:card"]')).toBe('summary_large_image');
    for (const image of ['meta[property="og:image"]', 'meta[name="twitter:image"]']) {
      expect(await content(page, image)).toMatch(/^https?:\/\//);
    }
  });
}

test('every page carries a title and description of its own', async ({ page }) => {
  const seen = new Set<string>();
  const paths = [
    '/',
    '/browse',
    '/two-player',
    '/category/puzzle',
    '/tag/relaxing',
    '/games-like/tile-valley',
    '/search',
    '/library',
  ];
  for (const path of paths) {
    await page.goto(path);
    seen.add(`${await page.title()} | ${await content(page, 'meta[name="description"]')}`);
  }

  expect(seen.size).toBe(paths.length);
});

test('a Game page previews with the JPEG share image of our Thumbnail copy', async ({ page }) => {
  await page.goto('/game/master-chess');

  const image = await content(page, 'meta[property="og:image"]');
  expect(image).toMatch(
    /^http:\/\/127\.0\.0\.1:3007\/thumbnails\/thumbnails\/v1\/master-chess\/[0-9a-f]{16}\/share\.jpg$/,
  );
  expect(await content(page, 'meta[name="twitter:image"]')).toBe(image);
});

test('other pages preview with the default card, which is a PNG', async ({ page, request }) => {
  await page.goto('/category/puzzle');

  const card = await content(page, 'meta[property="og:image"]');
  const response = await request.get(card ?? '');
  expect(response.status()).toBe(200);
  expect(response.headers()['content-type']).toBe('image/png');
});

test.describe('with indexing off', () => {
  test('robots.txt shuts every crawler out and names no sitemap', async ({ request }) => {
    const robots = await (await request.get('/robots.txt')).text();

    expect(robots).toMatch(/User-Agent: \*\s+Disallow: \/\s*$/);
    expect(robots).not.toContain('Sitemap');
  });

  for (const path of [
    '/',
    '/game/master-chess',
    '/category/puzzle',
    '/tag/relaxing',
    '/browse',
    '/games-like/tile-valley',
    '/search',
    '/library',
  ]) {
    test(`${path} is noindex`, async ({ page }) => {
      await page.goto(path);

      expect(await content(page, 'meta[name="robots"]')).toBe('noindex, nofollow');
    });
  }
});
