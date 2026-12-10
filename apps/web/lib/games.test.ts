import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  countPlays,
  listGamePages,
  listRankingsOrNone,
  listingPage,
  listingPageSize,
  randomGameOrNone,
  searchGamesOrNone,
} from './games';

function game(index: number) {
  return {
    slug: `game-${index}`,
    title: `Game ${index}`,
    embedUrl: `https://playgama.com/export/game/game-${index}`,
    thumbnailUrl: `https://static.playgama.com/game-${index}.png`,
    publishedAt: '2026-12-01T00:00:00.000Z',
    featured: false,
  };
}

function serveCatalog(total: number): URL[] {
  const requests: URL[] = [];
  vi.stubEnv('API_BASE_URL', 'http://api.test');
  vi.stubGlobal('fetch', async (request: Request) => {
    const url = new URL(request.url);
    requests.push(url);
    const start = Number(url.searchParams.get('cursor') ?? 0);
    const end = Math.min(total, start + Number(url.searchParams.get('limit')));
    const data = Array.from({ length: end - start }, (_, offset) => game(start + offset));
    return Response.json({ data, meta: { nextCursor: end < total ? String(end) : null } });
  });
  return requests;
}

describe('listingPage', () => {
  it.each([
    [undefined, 1],
    ['2', 2],
    ['0', 1],
    ['-3', 1],
    ['2.5', 1],
    ['abc', 1],
    ['999', 20],
    [['3', '4'], 1],
  ])('reads page=%j as %i', (raw, page) => {
    expect(listingPage(raw)).toBe(page);
  });
});

describe('listGamePages', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it('returns one page of Games and says more are waiting', async () => {
    serveCatalog(100);

    const { games, more } = await listGamePages({ category: 'puzzle' }, 1);

    expect(games).toHaveLength(listingPageSize);
    expect(more).toBe(true);
  });

  it('follows the cursor across requests of at most 100 Games for later pages', async () => {
    const requests = serveCatalog(500);

    const { games, more } = await listGamePages({}, 5);

    expect(games.map((listed) => listed.slug)).toEqual(
      Array.from({ length: 5 * listingPageSize }, (_, index) => `game-${index}`),
    );
    expect(more).toBe(true);
    expect(requests.map((url) => url.searchParams.get('limit'))).toEqual(['100', '100', '40']);
  });

  it('offers no more pages at the last page a listing can show', async () => {
    serveCatalog(2000);

    const { games, more } = await listGamePages({}, listingPage('20'));

    expect(games).toHaveLength(20 * listingPageSize);
    expect(more).toBe(false);
  });

  it('stops at the end of the Catalog', async () => {
    serveCatalog(60);

    const { games, more } = await listGamePages({}, 2);

    expect(games).toHaveLength(60);
    expect(more).toBe(false);
  });
});

describe('reads that must not be cached', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it('asks the API afresh for close matches and a random Game', async () => {
    const inits: unknown[] = [];
    vi.stubEnv('API_BASE_URL', 'http://api.test');
    vi.stubGlobal('fetch', async (request: Request, init?: unknown) => {
      inits.push(init);
      const data = new URL(request.url).pathname === '/v1/random-game' ? game(1) : [game(1)];
      return Response.json({ data, meta: { nextCursor: null } });
    });

    await searchGamesOrNone('robot battle', 3);
    await randomGameOrNone();

    expect(inits).toEqual([undefined, undefined]);
  });
});

describe('countPlays', () => {
  it.each([
    [1, '1 play'],
    [23, '23 plays'],
    [1380, '1,380 plays'],
    [1234567, '1,234,567 plays'],
  ])('writes %i as %s', (plays, text) => {
    expect(countPlays(plays)).toBe(text);
  });
});

describe('listRankingsOrNone', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  function serveRankings(failing: string) {
    const reads: { path: string; limit: string | null; tags: unknown }[] = [];
    vi.stubEnv('API_BASE_URL', 'http://api.test');
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    vi.stubGlobal('fetch', async (request: Request, init?: { next?: { tags?: unknown } }) => {
      const url = new URL(request.url);
      reads.push({
        path: url.pathname,
        limit: url.searchParams.get('limit'),
        tags: init?.next?.tags,
      });
      if (url.pathname === failing) return new Response(null, { status: 503 });
      return Response.json({
        data: [{ ...game(1), plays: 40, minutes: 90 }],
        meta: { nextCursor: null },
      });
    });
    return reads;
  }

  it('reads both rankings through the cached catalog reads', async () => {
    const reads = serveRankings('none');

    const rankings = await listRankingsOrNone(24);

    expect(rankings.trending.map(({ plays }) => plays)).toEqual([40]);
    expect(rankings.popular.map(({ plays }) => plays)).toEqual([40]);
    expect(reads).toEqual(
      expect.arrayContaining([
        { path: '/v1/trending-games', limit: '24', tags: ['catalog'] },
        { path: '/v1/popular-games', limit: '24', tags: ['catalog'] },
      ]),
    );
  });

  it.each([
    ['/v1/trending-games', 'trending', 'popular'],
    ['/v1/popular-games', 'popular', 'trending'],
  ] as const)('drops only the ranking whose read fails (%s)', async (failing, dropped, kept) => {
    serveRankings(failing);

    const rankings = await listRankingsOrNone(24);

    expect(rankings[dropped]).toEqual([]);
    expect(rankings[kept]).toHaveLength(1);
  });
});
