import { applyMigrations, createPrismaClient, type PrismaClient } from '@wgp/db';
import { syncFeed } from '@wgp/worker/feed-sync';
import { PLAYGAMA, playgamaAdapter } from '@wgp/worker/playgama-source';
import playgamaSample from '@wgp/worker/playgama-sample' with { type: 'json' };
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { type StartedApi, startApi } from './start-api.js';

const catalogCacheControl = 'public, max-age=60, s-maxage=300, stale-while-revalidate=86400';
const extraGameCount = 120;
const extraSlugsNewestFirst = Array.from(
  { length: extraGameCount },
  (_, index) => `extra-game-${extraGameCount - index}`,
);

interface ListedGame {
  slug: string;
  title: string;
  embedUrl: string;
  thumbnailUrl: string;
  publishedAt: string;
  featured: boolean;
}

interface GameList {
  data: ListedGame[];
  meta: { nextCursor: string | null };
}

function encodeCursor(value: unknown): string {
  return Buffer.from(JSON.stringify(value)).toString('base64url');
}

describe('the Catalog over HTTP', () => {
  let api: StartedApi;
  let prisma: PrismaClient;

  async function listGames(query = ''): Promise<GameList> {
    const response = await fetch(`${api.baseUrl}/v1/games${query}`);
    expect(response.status).toBe(200);
    return (await response.json()) as GameList;
  }

  async function walkCatalog(limit: number): Promise<{ pages: GameList[]; slugs: string[] }> {
    const pages: GameList[] = [];
    let cursor: string | null = null;
    do {
      const query: string = `?limit=${limit}${cursor === null ? '' : `&cursor=${cursor}`}`;
      const page = await listGames(query);
      pages.push(page);
      cursor = page.meta.nextCursor;
    } while (cursor !== null && pages.length < 1_000);
    return { pages, slugs: pages.flatMap((page) => page.data.map((game) => game.slug)) };
  }

  beforeAll(async () => {
    api = await startApi();
    const databaseUrl = api.postgres.getConnectionUri();
    applyMigrations(databaseUrl);
    prisma = createPrismaClient(databaseUrl);
    await syncFeed(
      prisma,
      PLAYGAMA,
      playgamaAdapter(async () => playgamaSample),
    );
    const feed = await prisma.feed.findUniqueOrThrow({ where: { name: PLAYGAMA } });
    await prisma.game.createMany({
      data: Array.from({ length: extraGameCount }, (_, index) => {
        const number = index + 1;
        return {
          id: `00000000-0000-7000-8000-${String(number).padStart(12, '0')}`,
          feedId: feed.id,
          feedGameId: `extra-${number}`,
          slug: `extra-game-${number}`,
          title: `Extra Game ${number}`,
          embedUrl: `https://playgama.com/export/game/extra-game-${number}`,
          thumbnailUrl: `https://static.playgama.com/extra-game-${number}.png`,
          publishedAt: new Date(Date.UTC(2026, 0, 1) + Math.floor(index / 3) * 60_000),
        };
      }),
    });
    await prisma.game.update({
      where: { slug: 'mahjong-lines' },
      data: { status: 'hidden', hiddenReason: 'manual' },
    });
    await prisma.game.update({ where: { slug: 'tile-valley' }, data: { status: 'broken' } });
  });

  afterAll(async () => {
    await prisma?.$disconnect();
    await api?.stop();
  });

  it('wraps Games in { data, meta: { nextCursor } } with only public fields', async () => {
    const response = await fetch(`${api.baseUrl}/v1/games?limit=100`);

    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe(catalogCacheControl);
    const body = (await response.json()) as GameList;
    expect(Object.keys(body)).toEqual(['data', 'meta']);
    expect(body.meta).toEqual({ nextCursor: expect.any(String) });
    expect(body.data.find((game) => game.slug === 'master-chess')).toEqual({
      slug: 'master-chess',
      title: 'Master Chess',
      embedUrl: 'https://playgama.com/export/game/master-chess',
      thumbnailUrl:
        'https://static.playgama.com/p-img/pg/master-chess/big-preview/52cdd471a5044f1e94c36787ee523746?width=448',
      thumbnailSrcSet: null,
      squareThumbnailUrl:
        'https://static.playgama.com/p-img/pg/backfill/game-86262/icon/f565a4e4737045152e0e5800694d608304b9e28d3f23ea052257e6699fd3a27c?width=448',
      squareThumbnailSrcSet: null,
      publishedAt: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/),
      updatedAt: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/),
      featured: false,
    });
    for (const game of body.data) {
      expect(Object.keys(game).sort()).toEqual([
        'embedUrl',
        'featured',
        'publishedAt',
        'slug',
        'squareThumbnailSrcSet',
        'squareThumbnailUrl',
        'thumbnailSrcSet',
        'thumbnailUrl',
        'title',
        'updatedAt',
      ]);
    }
  });

  it('lists only active Games, leaving hidden and broken Games out', async () => {
    const { slugs } = await walkCatalog(100);

    expect(slugs).toHaveLength(extraGameCount + 8);
    expect(slugs).not.toContain('mahjong-lines');
    expect(slugs).not.toContain('tile-valley');
  });

  it('lists the newest Games first and breaks published_at ties by id', async () => {
    const { slugs } = await walkCatalog(100);

    expect(slugs.slice(0, 8).sort()).toEqual([
      'backgammon',
      'find-the-frog-hidden-objects',
      'golf-orbit',
      'master-chess',
      'nuts-puzzle-sort-by-color',
      'solitaire-the-collection',
      'sudoku-online',
      'word-finder',
    ]);
    expect(slugs.slice(8)).toEqual(extraSlugsNewestFirst);
  });

  it('walks the whole Catalog in cursor pages with no gaps or repeats', async () => {
    const all = await walkCatalog(100);
    const { pages, slugs } = await walkCatalog(7);

    expect(pages).toHaveLength(Math.ceil((extraGameCount + 8) / 7));
    expect(pages.slice(0, -1).every((page) => page.data.length === 7)).toBe(true);
    expect(pages.at(-1)?.meta.nextCursor).toBeNull();
    expect(new Set(slugs).size).toBe(slugs.length);
    expect(slugs).toEqual(all.slugs);
  });

  it('returns 24 Games per page by default', async () => {
    const body = await listGames();

    expect(body.data).toHaveLength(24);
    expect(body.meta.nextCursor).toEqual(expect.any(String));
  });

  it('returns up to 100 Games per page', async () => {
    const body = await listGames('?limit=100');

    expect(body.data).toHaveLength(100);
  });

  it.each(['0', '101', '-1', '2.5', 'abc'])(
    'rejects limit=%s as VALIDATION_FAILED',
    async (limit) => {
      const response = await fetch(`${api.baseUrl}/v1/games?limit=${limit}`, {
        headers: { 'x-request-id': 'bad-limit' },
      });

      expect(response.status).toBe(400);
      expect(response.headers.get('cache-control')).toBe('no-store');
      expect(await response.json()).toMatchObject({
        error: {
          code: 'VALIDATION_FAILED',
          requestId: 'bad-limit',
          details: [{ field: 'limit', message: expect.any(String) }],
        },
      });
    },
  );

  it.each([
    ['not base64url JSON', 'not-a-cursor'],
    ['an object', encodeCursor({ publishedAt: '2026-01-01T00:00:00.000Z' })],
    ['a bad date', encodeCursor(['yesterday', '00000000-0000-7000-8000-000000000001'])],
    ['a bad id', encodeCursor(['2026-01-01T00:00:00.000Z', 'not-a-uuid'])],
    [
      'a date Postgres cannot hold',
      encodeCursor(['-271821-04-20T00:00:00.000Z', '00000000-0000-7000-8000-000000000001']),
    ],
  ])('rejects a cursor that is %s as VALIDATION_FAILED', async (_case, cursor) => {
    const response = await fetch(`${api.baseUrl}/v1/games?cursor=${cursor}`);

    expect(response.status).toBe(400);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(await response.json()).toMatchObject({
      error: {
        code: 'VALIDATION_FAILED',
        details: [{ field: 'cursor', message: expect.any(String) }],
      },
    });
  });

  describe('filters', () => {
    const activePuzzles = [
      'find-the-frog-hidden-objects',
      'nuts-puzzle-sort-by-color',
      'solitaire-the-collection',
      'sudoku-online',
      'word-finder',
    ];

    it('lists only the active Games of one Category', async () => {
      const { data, meta } = await listGames('?category=puzzle&limit=100');

      expect(data.map((game) => game.slug).sort()).toEqual(activePuzzles);
      expect(meta.nextCursor).toBeNull();
    });

    it('pages one Category with the cursor, newest first', async () => {
      const all = await listGames('?category=puzzle&limit=100');
      const first = await listGames('?category=puzzle&limit=3');
      const second = await listGames(`?category=puzzle&limit=3&cursor=${first.meta.nextCursor}`);

      expect(first.data).toHaveLength(3);
      expect(second.meta.nextCursor).toBeNull();
      expect([...first.data, ...second.data].map((game) => game.slug)).toEqual(
        all.data.map((game) => game.slug),
      );
    });

    it('rejects a Category the contract does not know as VALIDATION_FAILED', async () => {
      const response = await fetch(`${api.baseUrl}/v1/games?category=horror`);

      expect(response.status).toBe(400);
      expect(await response.json()).toMatchObject({
        error: { code: 'VALIDATION_FAILED', details: [{ field: 'category' }] },
      });
    });

    it('lists only Featured Games when asked, and says which Games are Featured', async () => {
      await prisma.game.update({ where: { slug: 'golf-orbit' }, data: { featured: true } });
      await prisma.game.update({ where: { slug: 'mahjong-lines' }, data: { featured: true } });

      const featured = await listGames('?featured=true');
      const all = await listGames('?limit=100');

      expect(featured.data.map((game) => game.slug)).toEqual(['golf-orbit']);
      expect(featured.data[0]?.featured).toBe(true);
      expect(all.data.find((game) => game.slug === 'master-chess')?.featured).toBe(false);
      await prisma.game.updateMany({ data: { featured: false } });
    });

    it('lists only active Same-screen 2-player Games, page by page, when asked', async () => {
      await prisma.game.update({
        where: { slug: 'mahjong-lines' },
        data: { sameScreenTwoPlayer: true },
      });

      const firstPage = await listGames('?sameScreen=true&limit=1');
      const secondPage = await listGames(
        `?sameScreen=true&limit=1&cursor=${firstPage.meta.nextCursor}`,
      );

      expect(Object.keys(firstPage)).toEqual(['data', 'meta']);
      expect(firstPage.meta.nextCursor).toEqual(expect.any(String));
      expect(secondPage.meta.nextCursor).toBeNull();
      expect([...firstPage.data, ...secondPage.data].map((game) => game.slug).sort()).toEqual([
        'backgammon',
        'master-chess',
      ]);
      await prisma.game.update({
        where: { slug: 'mahjong-lines' },
        data: { sameScreenTwoPlayer: false },
      });
    });

    it('rejects sameScreen=yes as VALIDATION_FAILED', async () => {
      const response = await fetch(`${api.baseUrl}/v1/games?sameScreen=yes`);

      expect(response.status).toBe(400);
      expect(await response.json()).toMatchObject({
        error: { code: 'VALIDATION_FAILED', details: [{ field: 'sameScreen' }] },
      });
    });

    it('lists only the active Games of one Tag', async () => {
      const { data } = await listGames('?tag=brain-training&limit=100');

      expect(data.map((game) => game.slug).sort()).toEqual([
        'solitaire-the-collection',
        'word-finder',
      ]);
    });

    it('lists nothing for a Tag no Game has', async () => {
      const { data, meta } = await listGames('?tag=no-such-tag');

      expect(data).toEqual([]);
      expect(meta.nextCursor).toBeNull();
    });

    it('rejects a tag that is not a slug as VALIDATION_FAILED', async () => {
      const response = await fetch(`${api.baseUrl}/v1/games?tag=Brain%20Training!`);

      expect(response.status).toBe(400);
      expect(await response.json()).toMatchObject({
        error: { code: 'VALIDATION_FAILED', details: [{ field: 'tag' }] },
      });
    });

    it('rejects featured=yes as VALIDATION_FAILED', async () => {
      const response = await fetch(`${api.baseUrl}/v1/games?featured=yes`);

      expect(response.status).toBe(400);
    });
  });

  describe('GET /v1/tags/:slug', () => {
    it('names the Tag and counts its active Games', async () => {
      const response = await fetch(`${api.baseUrl}/v1/tags/brain-training`);

      expect(response.status).toBe(200);
      expect(response.headers.get('cache-control')).toBe(catalogCacheControl);
      expect(await response.json()).toEqual({
        data: { slug: 'brain-training', name: 'brain training', gameCount: 2 },
      });
    });

    it('returns 404 TAG_NOT_FOUND for an unknown Tag', async () => {
      const response = await fetch(`${api.baseUrl}/v1/tags/no-such-tag`, {
        headers: { 'x-request-id': 'tag-missing' },
      });

      expect(response.status).toBe(404);
      expect(await response.json()).toEqual({
        error: { code: 'TAG_NOT_FOUND', message: 'Tag not found', requestId: 'tag-missing' },
      });
    });
  });

  describe('GET /v1/tags', () => {
    interface TagList {
      data: { slug: string; name: string; gameCount: number }[];
      meta: { nextCursor: string | null };
    }

    async function listTags(query = ''): Promise<TagList> {
      const response = await fetch(`${api.baseUrl}/v1/tags${query}`);
      expect(response.status).toBe(200);
      return (await response.json()) as TagList;
    }

    async function walkTags(limit: number): Promise<TagList[]> {
      const pages: TagList[] = [];
      let cursor: string | null = null;
      do {
        pages.push(await listTags(`?limit=${limit}${cursor === null ? '' : `&cursor=${cursor}`}`));
        cursor = pages.at(-1)?.meta.nextCursor ?? null;
      } while (cursor !== null && pages.length < 100);
      return pages;
    }

    it('names every Tag and counts only its active Games', async () => {
      const response = await fetch(`${api.baseUrl}/v1/tags?limit=500`);

      expect(response.status).toBe(200);
      expect(response.headers.get('cache-control')).toBe(catalogCacheControl);
      const body = (await response.json()) as TagList;
      expect(body.meta).toEqual({ nextCursor: null });
      const bySlug = new Map(body.data.map((tag) => [tag.slug, tag]));
      expect(bySlug.get('mind')).toEqual({ slug: 'mind', name: 'mind', gameCount: 3 });
      expect(bySlug.get('brain-training')).toEqual({
        slug: 'brain-training',
        name: 'brain training',
        gameCount: 2,
      });
      expect(bySlug.get('relaxing')?.gameCount).toBe(1);
      expect(bySlug.get('tiles')?.gameCount).toBe(0);
    });

    it('walks every Tag in cursor pages with no gaps or repeats', async () => {
      const [all] = await walkTags(500);
      const pages = await walkTags(4);
      const slugs = pages.flatMap((page) => page.data.map((tag) => tag.slug));

      expect(pages.length).toBe(Math.ceil((all?.data.length ?? 0) / 4));
      expect(pages.slice(0, -1).every((page) => page.data.length === 4)).toBe(true);
      expect(slugs).toEqual(all?.data.map((tag) => tag.slug));
      expect(new Set(slugs).size).toBe(slugs.length);
    });

    it('returns 100 Tags per page by default', async () => {
      await prisma.tag.createMany({
        data: Array.from({ length: 120 }, (_, index) => ({
          slug: `extra-tag-${index}`,
          name: `extra tag ${index}`,
        })),
      });
      try {
        const body = await listTags();

        expect(body.data).toHaveLength(100);
        expect(body.meta.nextCursor).toEqual(expect.any(String));
      } finally {
        await prisma.tag.deleteMany({ where: { slug: { startsWith: 'extra-tag-' } } });
      }
    });

    it.each(['0', '501', 'abc'])('rejects limit=%s as VALIDATION_FAILED', async (limit) => {
      const response = await fetch(`${api.baseUrl}/v1/tags?limit=${limit}`);

      expect(response.status).toBe(400);
      expect(await response.json()).toMatchObject({
        error: { code: 'VALIDATION_FAILED', details: [{ field: 'limit' }] },
      });
    });

    it.each([
      ['not base64url', '!!!'],
      ['not a Tag slug', Buffer.from('Brain Training!').toString('base64url')],
    ])('rejects a cursor that is %s as VALIDATION_FAILED', async (_case, cursor) => {
      const response = await fetch(`${api.baseUrl}/v1/tags?cursor=${cursor}`);

      expect(response.status).toBe(400);
      expect(await response.json()).toMatchObject({
        error: { code: 'VALIDATION_FAILED', details: [{ field: 'cursor' }] },
      });
    });
  });

  describe('GET /v1/todays-pick', () => {
    async function todaysPick(): Promise<{ slug: string; description: string | null }> {
      const response = await fetch(`${api.baseUrl}/v1/todays-pick`);
      expect(response.status).toBe(200);
      expect(response.headers.get('cache-control')).toBe(catalogCacheControl);
      return ((await response.json()) as { data: { slug: string; description: string | null } })
        .data;
    }

    it('is the newest Game, with its details, when no Game is Featured', async () => {
      const { data: newest } = await listGames('?limit=1');

      const pick = await todaysPick();

      expect(pick.slug).toBe(newest[0]?.slug);
      expect(pick).toHaveProperty('description');
    });

    it('is one of the active Featured Games, the same one all day', async () => {
      await prisma.game.updateMany({
        where: { slug: { in: ['golf-orbit', 'master-chess', 'mahjong-lines'] } },
        data: { featured: true },
      });

      const first = await todaysPick();
      const second = await todaysPick();

      expect(['golf-orbit', 'master-chess']).toContain(first.slug);
      expect(second.slug).toBe(first.slug);
      await prisma.game.updateMany({ data: { featured: false } });
    });

    it('moves to the next Featured Game, in id order, at each UTC midnight', async () => {
      await prisma.game.updateMany({
        where: { slug: { in: ['golf-orbit', 'master-chess'] } },
        data: { featured: true },
      });
      const [firstById, secondById] = (
        await prisma.game.findMany({
          where: { featured: true, status: 'active' },
          orderBy: { id: 'asc' },
          select: { slug: true },
        })
      ).map(({ slug }) => slug);
      const pickAt = async (instant: string) => {
        vi.setSystemTime(new Date(instant));
        return (await todaysPick()).slug;
      };
      vi.useFakeTimers({ toFake: ['Date'] });
      try {
        expect(await pickAt('2026-12-04T00:00:00.000Z')).toBe(secondById);
        expect(await pickAt('2026-12-04T23:59:59.999Z')).toBe(secondById);
        expect(await pickAt('2026-12-05T00:00:00.000Z')).toBe(firstById);
        expect(await pickAt('2026-12-06T00:00:00.000Z')).toBe(secondById);
      } finally {
        vi.useRealTimers();
        await prisma.game.updateMany({ data: { featured: false } });
      }
    });
  });

  describe('GET /v1/catalog', () => {
    it('counts the active Games only', async () => {
      const response = await fetch(`${api.baseUrl}/v1/catalog`);

      expect(response.status).toBe(200);
      expect(response.headers.get('cache-control')).toBe(catalogCacheControl);
      expect(await response.json()).toEqual({ data: { gameCount: extraGameCount + 8 } });
    });
  });

  describe('GET /v1/games/:slug returns one Game', () => {
    it('wraps the Game in { data } with the list fields and its details', async () => {
      const { data: listed } = await listGames('?limit=100');
      const response = await fetch(`${api.baseUrl}/v1/games/master-chess`);

      expect(response.status).toBe(200);
      expect(response.headers.get('cache-control')).toBe(catalogCacheControl);
      const body = (await response.json()) as { data: ListedGame };
      expect(Object.keys(body)).toEqual(['data']);
      expect(body.data).toMatchObject(listed.find((game) => game.slug === 'master-chess') ?? {});
      expect(body.data).toMatchObject({
        slug: 'master-chess',
        title: 'Master Chess',
        embedUrl: 'https://playgama.com/export/game/master-chess',
      });
    });

    it.each([
      ['unknown', 'no-such-game'],
      ['hidden', 'mahjong-lines'],
      ['broken', 'tile-valley'],
    ])('returns 404 GAME_NOT_FOUND for a Game that is %s', async (_case, slug) => {
      const response = await fetch(`${api.baseUrl}/v1/games/${slug}`, {
        headers: { 'x-request-id': `game-${slug}` },
      });

      expect(response.status).toBe(404);
      expect(response.headers.get('cache-control')).toBe('no-store');
      expect(response.headers.get('x-request-id')).toBe(`game-${slug}`);
      expect(await response.json()).toEqual({
        error: { code: 'GAME_NOT_FOUND', message: 'Game not found', requestId: `game-${slug}` },
      });
    });
  });

  it.each([
    ['a Game slug', '/v1/games/mahjong%00lines', 'slug'],
    ['a Similar Games slug', '/v1/games/%00/similar', 'slug'],
    ['a Games like slug', '/v1/games/%00/games-like', 'slug'],
    ['a Tag slug', '/v1/tags/%00', 'slug'],
    ['a search', '/v1/search?q=chess%00', 'q'],
  ])(
    'answers 400 VALIDATION_FAILED, not 500, for a NUL character in %s',
    async (_case, path, field) => {
      const response = await fetch(`${api.baseUrl}${path}`);

      expect(response.status).toBe(400);
      expect(await response.json()).toMatchObject({
        error: {
          code: 'VALIDATION_FAILED',
          details: [{ field, message: `${field} must not contain a NUL character` }],
        },
      });
    },
  );
});
