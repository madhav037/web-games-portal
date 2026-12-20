import { type APIRequestContext, expect, test } from '@playwright/test';
import { createApiClient } from '@wgp/api-contract';
import { readAllPages } from '../lib/api';
import { blockGameHosts } from './block-game-hosts';
import { apiBaseUrl } from './site';

test.beforeEach(blockGameHosts);

test('robots.txt lets every crawler in but the admin pages, Surprise me, rooms, friends pages and the Swipe feed, and names the AI search crawlers', async ({
  request,
}) => {
  const robots = await (await request.get('/robots.txt')).text();

  expect(robots).toMatch(/User-Agent: \*\s+Allow: \//);
  expect(robots.match(/^Disallow: .*$/gm)).toEqual([
    'Disallow: /admin',
    'Disallow: /surprise',
    'Disallow: /r/',
    'Disallow: /friends',
    'Disallow: /f/',
    'Disallow: /swipe',
    'Disallow: /admin',
    'Disallow: /surprise',
    'Disallow: /r/',
    'Disallow: /friends',
    'Disallow: /f/',
    'Disallow: /swipe',
  ]);
  for (const crawler of [
    'OAI-SearchBot',
    'ChatGPT-User',
    'PerplexityBot',
    'ClaudeBot',
    'Applebot',
  ]) {
    expect(robots).toContain(`User-Agent: ${crawler}`);
  }
});

for (const path of ['/', '/game/master-chess', '/category/puzzle', '/tag/casual', '/browse']) {
  test(`${path} may be indexed`, async ({ page }) => {
    await page.goto(path);

    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'index, follow');
  });
}

for (const path of [
  '/search',
  '/search?q=chess',
  '/library',
  '/tag/relaxing',
  '/games-like/tile-valley',
  '/privacy',
  '/terms',
  '/contact',
  '/friends',
  '/f/abcdefgh',
]) {
  test(`${path} stays out of the index but its links are followed`, async ({ page }) => {
    await page.goto(path);

    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex, follow');
  });
}

const locs = (xml: string) => [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(([, loc]) => loc);

async function sitemapAt(request: APIRequestContext, url: string): Promise<string> {
  const response = await request.get(url);
  expect(response.status()).toBe(200);
  return response.text();
}

async function sitemapsFromRobots(request: APIRequestContext): Promise<string[]> {
  const robots = await (await request.get('/robots.txt')).text();
  const index = /^Sitemap: (\S+)$/m.exec(robots)?.[1] ?? '';
  return locs(await sitemapAt(request, index));
}

test('robots.txt points at a sitemap index of the Games, pages and Games like sitemaps', async ({
  request,
  baseURL,
}) => {
  expect(await sitemapsFromRobots(request)).toEqual([
    new URL('/sitemaps/games/sitemap.xml', baseURL).href,
    new URL('/sitemaps/pages/sitemap.xml', baseURL).href,
    new URL('/sitemaps/games-like/sitemap.xml', baseURL).href,
  ]);
});

test('the Games sitemap lists every active Game with its last change', async ({
  request,
  baseURL,
}) => {
  const [gamesSitemap = ''] = await sitemapsFromRobots(request);
  const xml = await sitemapAt(request, gamesSitemap);
  const listed = Object.fromEntries(
    [...xml.matchAll(/<loc>([^<]+)<\/loc>\s*<lastmod>([^<]+)<\/lastmod>/g)].map(
      ([, loc, lastmod]) => [loc, lastmod],
    ),
  );

  const expected = Object.fromEntries(
    (
      await readAllPages((cursor) =>
        createApiClient({ baseUrl: apiBaseUrl }).listGames({ cursor, limit: 100 }),
      )
    ).map(({ slug, updatedAt }) => [new URL(`/game/${slug}`, baseURL).href, updatedAt]),
  );
  expect(listed).toEqual(expected);
  expect(locs(xml)).toHaveLength(Object.keys(expected).length);
  expect(listed).toHaveProperty([new URL('/game/master-chess', baseURL).href]);
});

test('the pages sitemap lists home, browse, the two-player page, Categories and only indexable Tags', async ({
  request,
  baseURL,
}) => {
  const [, pagesSitemap = ''] = await sitemapsFromRobots(request);
  const urls = locs(await sitemapAt(request, pagesSitemap));
  const at = (path: string) => new URL(path, baseURL).href.replace(/\/$/, '');

  expect(urls).toEqual(
    expect.arrayContaining([
      at('/'),
      at('/browse'),
      at('/two-player'),
      at('/category/puzzle'),
      at('/tag/casual'),
    ]),
  );
  for (const path of [
    '/tag/relaxing',
    '/offline',
    '/search',
    '/library',
    '/privacy',
    '/terms',
    '/contact',
    '/friends',
    '/swipe',
  ]) {
    expect(urls).not.toContain(at(path));
  }
});

test('the Games like sitemap leaves out a page with fewer than 8 close matches', async ({
  request,
  baseURL,
}) => {
  const [, , gamesLikeSitemap = ''] = await sitemapsFromRobots(request);
  const xml = await sitemapAt(request, gamesLikeSitemap);

  expect(locs(xml)).not.toContain(new URL('/games-like/tile-valley', baseURL).href);
  expect(xml).not.toContain('<lastmod>');
});

test('the privacy policy shows the Contact address as an email link', async ({ page }) => {
  await page.goto('/privacy');

  const address = page.getByRole('link', { name: 'hello@ci.example.com' }).first();
  await expect(address).toHaveAttribute('href', 'mailto:hello@ci.example.com');
  await expect(page.getByText('Our contact address is being set up.')).toHaveCount(0);
});

test('the Contact page shows the Contact address as a large email link', async ({ page }) => {
  await page.goto('/contact');

  const address = page.getByRole('link', { name: 'hello@ci.example.com' });
  await expect(address).toHaveAttribute('href', 'mailto:hello@ci.example.com');
  await expect(page.getByText('Our contact address is being set up.')).toHaveCount(0);
});

test('the terms show the Contact address as an email link', async ({ page }) => {
  await page.goto('/terms');

  const address = page.getByRole('link', { name: 'hello@ci.example.com' }).first();
  await expect(address).toHaveAttribute('href', 'mailto:hello@ci.example.com');
  await expect(page.getByText('Our contact address is being set up.')).toHaveCount(0);
});
