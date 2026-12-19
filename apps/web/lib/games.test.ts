import { revalidateTag } from 'next/cache';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  countPlays,
  getGameOrNotFound,
  getGamesLikeOrNotFound,
  isGameMissing,
  isGamesLikeMissing,
  listGamePages,
  listRankingsOrNone,
  listingPage,
  listingPageSize,
  listSimilarGamesOrNone,
  randomGameOrNone,
  searchGamesOrNone,
} from './games';

const dataCache = vi.hoisted(() => {
  type Entry = { value: unknown; storedAt: number; revalidate: number; tags: string[] };
  const entries = new Map<string, Entry>();
  return {
    entries,
    options: [] as unknown[],
    async readThrough<R>(
      key: string,
      { revalidate, tags }: { revalidate: number; tags: string[] },
      load: () => Promise<R>,
      keeps: (value: R) => boolean,
    ): Promise<R> {
      const entry = entries.get(key);
      if (entry && Date.now() - entry.storedAt < entry.revalidate * 1000) return entry.value as R;
      const fresh = await load().catch((error: unknown) => {
        if (entry) return entry.value as R;
        throw error;
      });
      if (keeps(fresh)) entries.set(key, { value: fresh, storedAt: Date.now(), revalidate, tags });
      else if (entry) return entry.value as R;
      return fresh;
    },
    revalidateTag(tag: string, profile: unknown): void {
      for (const [key, entry] of entries) {
        if (!entry.tags.includes(tag)) continue;
        if (typeof profile === 'object' && profile !== null && 'expire' in profile) {
          entries.delete(key);
        } else {
          entry.storedAt = Number.NEGATIVE_INFINITY;
        }
      }
    },
  };
});

vi.mock('next/cache', () => ({
  revalidateTag: dataCache.revalidateTag,
  unstable_cache:
    <A extends unknown[], R>(
      load: (...args: A) => Promise<R>,
      keyParts: string[],
      options: { revalidate: number; tags: string[] },
    ) =>
    (...args: A): Promise<R> => {
      dataCache.options.push(options);
      return dataCache.readThrough(
        JSON.stringify([keyParts, args]),
        options,
        () => load(...args),
        () => true,
      );
    },
}));

vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND');
  },
}));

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

describe('a Game read through the catalog cache', () => {
  const refreshMs = 5000;
  let answer: 'game' | 'gone' | 'down';
  let fetchTags: unknown[];

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    dataCache.entries.clear();
    dataCache.options.length = 0;
    answer = 'game';
    fetchTags = [];
    vi.stubEnv('API_BASE_URL', 'http://api.test');
    vi.stubEnv('CATALOG_REVALIDATE_SECONDS', String(refreshMs / 1000));
    const api = async (): Promise<Response> => {
      if (answer === 'down') throw new TypeError('fetch failed');
      if (answer === 'gone') {
        return Response.json(
          { error: { code: 'GAME_NOT_FOUND', message: 'No such Game', requestId: 'r1' } },
          { status: 404 },
        );
      }
      return Response.json({ data: game(1), meta: { nextCursor: null } });
    };
    vi.stubGlobal(
      'fetch',
      async (request: Request, init?: { next?: { revalidate: number; tags: string[] } }) => {
        if (!init?.next) return api();
        fetchTags.push(init.next.tags);
        const response = await dataCache.readThrough(
          request.url,
          init.next,
          api,
          (fresh) => fresh.status === 200,
        );
        return response.clone();
      },
    );
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it('turns the page of a Game that left the catalog into not found after one refresh time, though a 404 never replaces a cached Game', async () => {
    expect((await getGameOrNotFound('game-1')).title).toBe('Game 1');

    answer = 'gone';
    vi.advanceTimersByTime(refreshMs);

    await expect(getGameOrNotFound('game-1')).rejects.toThrow('NEXT_NOT_FOUND');
    expect(await isGameMissing('game-1')).toBe(true);
    answer = 'down';
    await expect(getGameOrNotFound('game-1')).rejects.toThrow('NEXT_NOT_FOUND');
  });

  it('turns the page of a Game into not found on the next call once its game tag is expired', async () => {
    expect((await getGameOrNotFound('game-1')).title).toBe('Game 1');

    answer = 'gone';
    revalidateTag('game:game-1', { expire: 0 });

    await expect(getGameOrNotFound('game-1')).rejects.toThrow('NEXT_NOT_FOUND');
    expect(await isGameMissing('game-1')).toBe(true);
  });

  it('turns the Games like page of a Game that left the catalog into not found after one refresh time', async () => {
    await getGamesLikeOrNotFound('game-1');

    answer = 'gone';
    vi.advanceTimersByTime(refreshMs);

    await expect(getGamesLikeOrNotFound('game-1')).rejects.toThrow('NEXT_NOT_FOUND');
    expect(await isGamesLikeMissing('game-1')).toBe(true);
  });

  it('turns the Games like page of a Game into not found on the next call once its game tag is expired', async () => {
    await getGamesLikeOrNotFound('game-1');

    answer = 'gone';
    revalidateTag('game:game-1', { expire: 0 });

    await expect(getGamesLikeOrNotFound('game-1')).rejects.toThrow('NEXT_NOT_FOUND');
  });

  it('keeps serving a Game after a catalog purge while the API is down', async () => {
    await getGameOrNotFound('game-1');
    await getGamesLikeOrNotFound('game-1');

    answer = 'down';
    revalidateTag('catalog', 'max');

    expect((await getGameOrNotFound('game-1')).title).toBe('Game 1');
    await expect(getGamesLikeOrNotFound('game-1')).resolves.toBeDefined();
    expect(await isGameMissing('game-1')).toBe(false);
  });

  it('keeps serving the last Game it read while the API is down', async () => {
    await getGameOrNotFound('game-1');

    answer = 'down';
    vi.advanceTimersByTime(refreshMs);

    expect((await getGameOrNotFound('game-1')).title).toBe('Game 1');
    expect(await isGameMissing('game-1')).toBe(false);
  });

  it('refreshes every read of one Game with the catalog refresh time, the catalog tag and its game tag', async () => {
    await getGameOrNotFound('game-1');
    await getGamesLikeOrNotFound('game-1');
    await listSimilarGamesOrNone('game-1', 8);

    const tags = ['catalog', 'game:game-1'];
    expect(dataCache.options).toEqual([
      { revalidate: 5, tags },
      { revalidate: 5, tags },
    ]);
    expect(fetchTags).toEqual([tags, tags, tags]);
  });

  it('keeps no cache entry for an address that was never a Game', async () => {
    answer = 'gone';

    await expect(getGameOrNotFound('no-such-game')).rejects.toThrow('NEXT_NOT_FOUND');
    expect(await isGameMissing('no-such-game')).toBe(true);
    expect(dataCache.entries.size).toBe(0);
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
