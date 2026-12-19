import { type APIRequestContext, expect, test } from '@playwright/test';
import { blockGameHosts } from './block-game-hosts';

type Node = { '@type': string; [key: string]: unknown };
type ListItem = { position: number; [key: string]: unknown };

const siteLinkKeys = new Set(['url', 'item', 'logo', 'target']);

function siteLinks(value: unknown): string[] {
  if (Array.isArray(value)) return value.flatMap(siteLinks);
  if (typeof value !== 'object' || value === null) return [];
  return Object.entries(value).flatMap(([key, inner]) =>
    siteLinkKeys.has(key) && typeof inner === 'string' ? [inner] : siteLinks(inner),
  );
}

async function structuredDataIn(
  request: APIRequestContext,
  baseURL: string | undefined,
  path: string,
) {
  const response = await request.get(path);
  expect(response.status()).toBe(200);
  const html = await response.text();
  const scripts = [...html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/gs)].map(
    ([, json]) => JSON.parse(json ?? '') as { '@context': string; '@graph': Node[] },
  );
  expect(scripts).toHaveLength(1);
  expect(scripts[0]?.['@context']).toBe('https://schema.org');
  const graph = scripts[0]?.['@graph'] ?? [];
  const origin = new URL(baseURL ?? '').origin;
  for (const link of siteLinks(graph)) expect(link.startsWith(origin)).toBe(true);
  const canonical = /<link rel="canonical" href="([^"]+)"/.exec(html)?.[1];
  return { graph, canonical, origin };
}

const nodeOf = (graph: Node[], type: string) => {
  const node = graph.find((candidate) => candidate['@type'] === type);
  expect(node, `${type} in the JSON-LD`).toBeDefined();
  return node ?? { '@type': type };
};

const itemsOf = (node: Node) => node.itemListElement as ListItem[];

test('home describes the Organization and the WebSite with its search, on the site address', async ({
  request,
  baseURL,
}) => {
  const { graph, canonical, origin } = await structuredDataIn(request, baseURL, '/');

  expect(nodeOf(graph, 'Organization')).toMatchObject({ name: 'Playnest', url: canonical });
  expect(nodeOf(graph, 'WebSite')).toMatchObject({
    url: canonical,
    potentialAction: { '@type': 'SearchAction', target: `${origin}/search?q={search_term_string}` },
  });
});

test('a Game page describes the VideoGame and its breadcrumb trail', async ({
  request,
  baseURL,
}) => {
  const { graph, canonical, origin } = await structuredDataIn(
    request,
    baseURL,
    '/game/master-chess',
  );

  const game = nodeOf(graph, 'VideoGame');
  expect(game).toMatchObject({ name: 'Master Chess', url: canonical, isAccessibleForFree: true });
  expect(game.image).toMatch(
    /^http:\/\/127\.0\.0\.1:3007\/thumbnails\/thumbnails\/v1\/master-chess\/[0-9a-f]{16}\/share\.jpg$/,
  );
  const trail = itemsOf(nodeOf(graph, 'BreadcrumbList'));
  expect(trail[0]).toMatchObject({ position: 1, name: 'Home', item: origin });
  expect(trail.at(-1)).toMatchObject({ name: 'Master Chess', item: canonical });
});

for (const path of ['/category/puzzle', '/tag/relaxing', '/two-player']) {
  test(`${path} lists its Games and its breadcrumb trail`, async ({ request, baseURL }) => {
    const { graph, canonical, origin } = await structuredDataIn(request, baseURL, path);

    const trail = itemsOf(nodeOf(graph, 'BreadcrumbList'));
    expect(trail.map(({ item }) => item)).toEqual([origin, canonical]);
    const games = itemsOf(nodeOf(graph, 'ItemList'));
    expect(games.length).toBeGreaterThan(0);
    games.forEach((game, index) => {
      expect(game.position).toBe(index + 1);
      const gamePath = `${origin}/game/`;
      const url = String(game.url);
      expect(url.startsWith(gamePath)).toBe(true);
      expect(url.slice(gamePath.length)).toMatch(/^[a-z0-9-]+$/);
    });
  });
}

test('a Games like page trails Home, the Game and itself, and lists the Games it shows in order', async ({
  page,
  request,
  baseURL,
}) => {
  const { graph, canonical, origin } = await structuredDataIn(
    request,
    baseURL,
    '/games-like/tile-valley',
  );

  const trail = itemsOf(nodeOf(graph, 'BreadcrumbList'));
  expect(trail.map(({ name, item }) => [name, item])).toEqual([
    ['Home', origin],
    ['Tile Valley', `${origin}/game/tile-valley`],
    ['Games like Tile Valley', canonical],
  ]);
  await blockGameHosts({ page });
  await page.goto('/games-like/tile-valley');
  const shown = await page
    .getByRole('main')
    .getByRole('link')
    .filter({ hasText: 'Shares ' })
    .evaluateAll((links) => links.map((link) => (link as HTMLAnchorElement).href));
  const sameView = JSON.parse(
    (await page.locator('script[type="application/ld+json"]').textContent()) ?? '',
  ) as { '@graph': Node[] };
  expect(shown.length).toBeGreaterThan(0);
  expect(
    itemsOf(nodeOf(sameView['@graph'], 'ItemList')).map(({ position, url }) => [position, url]),
  ).toEqual(shown.map((url, index) => [index + 1, url]));
  expect(itemsOf(nodeOf(graph, 'ItemList')).length).toBeGreaterThan(0);
});
