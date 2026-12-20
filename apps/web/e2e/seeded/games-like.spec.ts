import { expect, test } from '@playwright/test';
import { linkName } from '../accessible-name';
import { blockGameHosts } from '../block-game-hosts';
import { apiBaseUrl } from '../site';

test.beforeEach(blockGameHosts);

for (const [slug, title, atLeast, atMost] of [
  ['tile-valley', 'Tile Valley', 8, 24],
  ['golf-orbit', 'Golf Orbit', 1, 7],
] as const) {
  test(`the seeded Catalog gives ${title} between ${atLeast} and ${atMost} close matches on its page`, async ({
    page,
    request,
  }) => {
    const { data } = (await (
      await request.get(`${apiBaseUrl}/v1/games/${slug}/games-like`)
    ).json()) as { data: { matchCount: number; games: unknown[] } };
    expect(data.matchCount).toBeGreaterThanOrEqual(atLeast);
    expect(data.games.length).toBeLessThanOrEqual(atMost);
    if (atMost < 24) expect(data.matchCount).toBeLessThanOrEqual(atMost);

    await page.goto(`/games-like/${slug}`);

    await expect(page.getByRole('heading', { level: 1 })).toHaveText(`Games like ${title}`);
    await expect(
      page.getByRole('main').getByRole('link').filter({ hasText: 'Shares ' }),
    ).toHaveCount(data.games.length);
  });
}

test('each Games like tile shows its real minutes this week under the phone and PC fact, and none without a figure', async ({
  page,
  request,
}) => {
  const { data } = (await (
    await request.get(`${apiBaseUrl}/v1/games/tile-valley/games-like`)
  ).json()) as { data: { games: { slug: string; minutesThisWeek: number | null }[] } };
  const minutes = new Map(
    data.games.map(({ slug, minutesThisWeek }) => [`/game/${slug}`, minutesThisWeek]),
  );
  expect([...minutes.values()].some((value) => value === null)).toBe(true);
  expect([...minutes.values()].some((value) => value !== null)).toBe(true);

  await page.goto('/games-like/tile-valley');

  const tiles = await page.getByRole('main').getByRole('link').filter({ hasText: 'Shares ' }).all();
  expect(tiles).toHaveLength(data.games.length);
  for (const tile of tiles) {
    const value = minutes.get((await tile.getAttribute('href')) ?? '');
    expect(value).toBeDefined();
    if (value === null || value === undefined) {
      await expect(tile).not.toContainText('played this week');
    } else {
      const name = await linkName(tile);
      const figure = ` ${value.toLocaleString('en-US')}`;
      expect(
        [`${figure} minute played this week`, `${figure} minutes played this week`].some((ending) =>
          name.endsWith(ending),
        ),
      ).toBe(true);
    }
  }
});

test('the Game page of a Game with 8 or more close matches links its Games like page beside More games like this', async ({
  page,
}) => {
  await page.goto('/game/tile-valley');

  const section = page.getByRole('region', { name: 'More games like this' });
  const link = section.getByRole('link', { name: 'See all games like Tile Valley' });
  await expect(link).toHaveAttribute('href', '/games-like/tile-valley');
  await link.focus();
  await expect(link).toBeFocused();
  await expect(link).toHaveCSS('outline-style', 'solid');
});

test('the Game page of a Game with 1 to 7 close matches does not link a Games like page', async ({
  page,
}) => {
  await page.goto('/game/golf-orbit');

  await expect(page.getByRole('region', { name: 'More games like this' })).toBeVisible();
  await expect(page.getByRole('link', { name: /^See all games like/ })).toHaveCount(0);
  await expect(page.locator('a[href^="/games-like/"]')).toHaveCount(0);
});

for (const [slug, robots] of [
  ['tile-valley', 'index, follow'],
  ['golf-orbit', 'noindex, follow'],
] as const) {
  test(`with indexing on, the Games like page for ${slug} is ${robots}`, async ({ page }) => {
    await page.goto(`/games-like/${slug}`);

    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', robots);
  });
}

test('an indexable Games like page states its title, description, canonical URL and the Game’s preview card', async ({
  page,
  request,
  baseURL,
}) => {
  const { data } = (await (
    await request.get(`${apiBaseUrl}/v1/games/tile-valley/games-like`)
  ).json()) as {
    data: { game: { thumbnailUrl: string }; games: { title: string }[] };
  };
  const [first, second, third] = data.games.map(({ title }) => title);
  const canonical = new URL('/games-like/tile-valley', baseURL).href;
  const card = new URL(data.game.thumbnailUrl);
  card.searchParams.set('width', '1200');

  await page.goto('/games-like/tile-valley');

  await expect(page).toHaveTitle(
    `Games like Tile Valley: ${data.games.length} free games to play now on Playnest`,
  );
  const meta = (selector: string, attribute = 'content') =>
    page.locator(selector).first().getAttribute(attribute);
  expect(await meta('meta[name="description"]')).toBe(
    `Like Tile Valley? Try ${first}, ${second}, ${third} and more free games in your browser on Playnest. No downloads, no sign-up.`,
  );
  expect(await meta('link[rel="canonical"]', 'href')).toBe(canonical);
  expect(await meta('meta[property="og:url"]')).toBe(canonical);
  expect(await meta('meta[property="og:title"]')).toBe(await page.title());
  expect(await meta('meta[property="og:image"]')).toBe(card.href);
  expect(await meta('meta[name="twitter:image"]')).toBe(card.href);
  expect(await meta('meta[name="twitter:card"]')).toBe('summary_large_image');
});

test('the Games like sitemap lists the page with 8 or more close matches and not the one with fewer', async ({
  request,
  baseURL,
}) => {
  const index = await (await request.get('/sitemap.xml')).text();
  const sitemapUrl = new URL('/sitemaps/games-like/sitemap.xml', baseURL).href;
  expect(index).toContain(`<loc>${sitemapUrl}</loc>`);
  const response = await request.get(sitemapUrl);
  expect(response.status()).toBe(200);
  const xml = await response.text();
  const listed = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(([, loc]) => loc);

  const { data } = (await (await request.get(`${apiBaseUrl}/v1/games-like?limit=500`)).json()) as {
    data: { slug: string }[];
  };
  expect(listed).toEqual(data.map(({ slug }) => new URL(`/games-like/${slug}`, baseURL).href));
  expect(listed).toContain(new URL('/games-like/tile-valley', baseURL).href);
  expect(listed).not.toContain(new URL('/games-like/golf-orbit', baseURL).href);
  expect(xml).not.toContain('<lastmod>');
});
