import { type APIRequestContext, expect, test } from '@playwright/test';

type Node = { '@type': string; [key: string]: unknown };

const siteLinkKeys = new Set(['url', 'item', 'logo', 'target']);

function siteLinks(value: unknown): string[] {
  if (Array.isArray(value)) return value.flatMap(siteLinks);
  if (typeof value !== 'object' || value === null) return [];
  return Object.entries(value).flatMap(([key, inner]) =>
    siteLinkKeys.has(key) && typeof inner === 'string' ? [inner] : siteLinks(inner),
  );
}

async function firstHtml(request: APIRequestContext, path: string) {
  const response = await request.get(path);
  expect(response.status()).toBe(200);
  const html = await response.text();
  const scripts = [...html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/gs)].map(
    ([, json]) => JSON.parse(json ?? '') as { '@context': string; '@graph': Node[] },
  );
  expect(scripts).toHaveLength(1);
  expect(scripts[0]?.['@context']).toBe('https://schema.org');
  const canonical = /<link rel="canonical" href="([^"]+)"/.exec(html)?.[1];
  return { graph: scripts[0]?.['@graph'] ?? [], canonical };
}

const nodeOf = (graph: Node[], type: string) => {
  const node = graph.find((candidate) => candidate['@type'] === type);
  expect(node, `${type} in the JSON-LD`).toBeDefined();
  return node ?? { '@type': type };
};

const itemsOf = (node: Node) =>
  node.itemListElement as { position: number; [key: string]: unknown }[];

test('home describes the Organization and the WebSite with its search, on the site address', async ({
  request,
  baseURL,
}) => {
  const { graph, canonical } = await firstHtml(request, '/');
  const origin = new URL(baseURL ?? '').origin;

  expect(nodeOf(graph, 'Organization').logo).toMatch(new RegExp(`^${origin}/`));
  const site = nodeOf(graph, 'WebSite');
  expect(site.url).toBe(canonical);
  expect(site.potentialAction).toMatchObject({
    '@type': 'SearchAction',
    target: `${origin}/search?q={search_term_string}`,
  });
  for (const link of siteLinks(graph)) expect(link.startsWith(origin)).toBe(true);
});

test('a Game page describes the VideoGame and its breadcrumb trail', async ({
  request,
  baseURL,
}) => {
  const { graph, canonical } = await firstHtml(request, '/game/master-chess');
  const origin = new URL(baseURL ?? '').origin;

  const game = nodeOf(graph, 'VideoGame');
  expect(game).toMatchObject({ name: 'Master Chess', url: canonical, isAccessibleForFree: true });
  expect(game.image).toMatch(/^https:\/\//);
  const trail = itemsOf(nodeOf(graph, 'BreadcrumbList'));
  expect(trail[0]).toMatchObject({ position: 1, name: 'Home', item: origin });
  expect(trail.at(-1)).toMatchObject({ name: 'Master Chess', item: canonical });
  for (const link of siteLinks(graph)) expect(link.startsWith(origin)).toBe(true);
});

for (const path of ['/category/puzzle', '/tag/relaxing']) {
  test(`${path} lists its Games and its breadcrumb trail`, async ({ request, baseURL }) => {
    const { graph, canonical } = await firstHtml(request, path);
    const origin = new URL(baseURL ?? '').origin;

    const trail = itemsOf(nodeOf(graph, 'BreadcrumbList'));
    expect(trail.map(({ item }) => item)).toEqual([origin, canonical]);
    const games = itemsOf(nodeOf(graph, 'ItemList'));
    expect(games.length).toBeGreaterThan(0);
    games.forEach((game, index) => {
      expect(game.position).toBe(index + 1);
      expect(game.url).toMatch(new RegExp(`^${origin}/game/[a-z0-9-]+$`));
    });
    for (const link of siteLinks(graph)) expect(link.startsWith(origin)).toBe(true);
  });
}
