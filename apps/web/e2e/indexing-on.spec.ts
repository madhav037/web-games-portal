import { type APIRequestContext, expect, test } from '@playwright/test';
import type { Game } from '@wgp/api-contract';
import { blockGameHosts } from './block-game-hosts';
import { apiBaseUrl } from './site';

test.beforeEach(blockGameHosts);

test('robots.txt lets every crawler in and names the AI search crawlers', async ({ request }) => {
  const robots = await (await request.get('/robots.txt')).text();

  expect(robots).toMatch(/User-Agent: \*\s+Allow: \//);
  expect(robots).not.toContain('Disallow');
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

for (const path of ['/search', '/search?q=chess', '/recent', '/tag/relaxing']) {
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

async function activeGames(request: APIRequestContext): Promise<Game[]> {
  const games: Game[] = [];
  let cursor: string | null = null;
  do {
    const query: string = cursor ? `&cursor=${encodeURIComponent(cursor)}` : '';
    const page = (await (await request.get(`${apiBaseUrl}/v1/games?limit=100${query}`)).json()) as {
      data: Game[];
      meta: { nextCursor: string | null };
    };
    games.push(...page.data);
    cursor = page.meta.nextCursor;
  } while (cursor);
  return games;
}

test('robots.txt points at a sitemap index of the Games and pages sitemaps', async ({
  request,
  baseURL,
}) => {
  expect(await sitemapsFromRobots(request)).toEqual([
    new URL('/sitemap/games.xml', baseURL).href,
    new URL('/sitemap/pages.xml', baseURL).href,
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
    (await activeGames(request)).map(({ slug, updatedAt }) => [
      new URL(`/game/${slug}`, baseURL).href,
      updatedAt,
    ]),
  );
  expect(listed).toEqual(expected);
  expect(locs(xml)).toHaveLength(Object.keys(expected).length);
  expect(listed).toHaveProperty([new URL('/game/master-chess', baseURL).href]);
});

test('the pages sitemap lists home, browse, Categories and only indexable Tags', async ({
  request,
  baseURL,
}) => {
  const [, pagesSitemap = ''] = await sitemapsFromRobots(request);
  const urls = locs(await sitemapAt(request, pagesSitemap));
  const at = (path: string) => new URL(path, baseURL).href.replace(/\/$/, '');

  expect(urls).toEqual(
    expect.arrayContaining([at('/'), at('/browse'), at('/category/puzzle'), at('/tag/casual')]),
  );
  for (const path of ['/tag/relaxing', '/offline', '/search', '/recent']) {
    expect(urls).not.toContain(at(path));
  }
});
