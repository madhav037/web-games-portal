import { applyMigrations, createPrismaClient, type GameStatus, type PrismaClient } from '@wgp/db';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { type StartedApi, startApi } from './start-api.js';

interface Named {
  slug: string;
  name: string;
}

interface GamesLikeItem {
  slug: string;
  title: string;
  category: Named | null;
  sharedCategories: Named[];
  sharedTags: Named[];
  playsOnPhone: boolean;
  playsOnPc: boolean;
  minutesThisWeek: number | null;
}

interface GamesLike {
  game: {
    slug: string;
    title: string;
    thumbnailUrl: string;
    categories: Named[];
    tags: (Named & { gameCount: number })[];
  };
  matchCount: number;
  indexable: boolean;
  games: GamesLikeItem[];
}

interface GameDetailSeen {
  hasGamesLikePage: boolean;
}

interface SeedGame {
  slug: string;
  categories?: string[];
  tags?: string[];
  status?: GameStatus;
  day?: number;
  playsOnPhone?: boolean;
}

const numbered = (prefix: string, count: number) =>
  Array.from({ length: count }, (_, index) => `${prefix}-${String(index + 1).padStart(2, '0')}`);

const seed: SeedGame[] = [
  { slug: 'pivot', categories: ['puzzle', 'board-card'], tags: ['tiles', 'mahjong', 'relaxing'] },
  {
    slug: 'best-match',
    categories: ['puzzle', 'board-card'],
    tags: ['tiles', 'mahjong', 'relaxing'],
    day: 1,
    playsOnPhone: true,
  },
  ...numbered('pivot-match', 29).map((slug, index) => ({
    slug,
    categories: ['puzzle'],
    tags: ['tiles'],
    day: 2 + index,
  })),
  { slug: 'puzzle-only', categories: ['puzzle'], day: 90 },
  { slug: 'hidden-match', categories: ['puzzle'], tags: ['tiles'], status: 'hidden', day: 91 },
  { slug: 'broken-match', categories: ['puzzle'], tags: ['tiles'], status: 'broken', day: 92 },
  { slug: 'seven', categories: ['racing-driving'], tags: ['drift'] },
  ...numbered('seven-match', 7).map((slug) => ({
    slug,
    categories: ['racing-driving'],
    tags: ['drift'],
  })),
  { slug: 'eight', categories: ['cooking'], tags: ['pizza'] },
  ...numbered('eight-match', 8).map((slug) => ({
    slug,
    categories: ['cooking'],
    tags: ['pizza'],
  })),
  { slug: 'lonely', categories: ['sports'], tags: ['golf'] },
  { slug: 'hidden-pivot', categories: ['puzzle'], tags: ['tiles'], status: 'hidden' },
  { slug: 'broken-pivot', categories: ['puzzle'], tags: ['tiles'], status: 'broken' },
];

const categoryNames: Record<string, string> = {
  puzzle: 'Puzzle',
  'board-card': 'Board & Card',
  'racing-driving': 'Racing & Driving',
  cooking: 'Cooking',
  sports: 'Sports',
};

const dayMs = 24 * 60 * 60 * 1000;

describe('Games like pages', () => {
  let api: StartedApi;
  let prisma: PrismaClient;

  async function gamesLike(slug: string): Promise<GamesLike> {
    const response = await fetch(`${api.baseUrl}/v1/games/${slug}/games-like`);
    expect(response.status).toBe(200);
    return ((await response.json()) as { data: GamesLike }).data;
  }

  beforeAll(async () => {
    api = await startApi();
    const databaseUrl = api.postgres.getConnectionUri();
    applyMigrations(databaseUrl);
    prisma = createPrismaClient(databaseUrl);
    const feed = await prisma.feed.create({ data: { name: 'test-feed' } });
    for (const [slug, name] of Object.entries(categoryNames)) {
      await prisma.category.create({ data: { slug, name } });
    }
    for (const slug of ['tiles', 'mahjong', 'relaxing', 'drift', 'pizza', 'golf']) {
      await prisma.tag.create({ data: { slug, name: slug[0]?.toUpperCase() + slug.slice(1) } });
    }
    for (const {
      slug,
      categories = [],
      tags = [],
      status = 'active',
      day = 0,
      playsOnPhone = false,
    } of seed) {
      await prisma.game.create({
        data: {
          feedId: feed.id,
          feedGameId: slug,
          slug,
          title: `Title ${slug}`,
          embedUrl: `https://example.com/${slug}`,
          thumbnailUrl: `https://example.com/${slug}.png`,
          status,
          hiddenReason: status === 'hidden' ? 'manual' : null,
          playsOnPhone,
          playsOnPc: true,
          publishedAt: new Date(Date.UTC(2026, 0, 1 + day)),
          categories: { create: categories.map((c) => ({ category: { connect: { slug: c } } })) },
          tags: { create: tags.map((t) => ({ tag: { connect: { slug: t } } })) },
        },
      });
    }
  });

  afterAll(async () => {
    await prisma?.$disconnect();
    await api?.stop();
  });

  it('returns the Game and up to 24 close matches, best first, with the true match count', async () => {
    const response = await fetch(`${api.baseUrl}/v1/games/pivot/games-like`);

    expect(response.headers.get('cache-control')).toBe(
      'public, max-age=60, s-maxage=300, stale-while-revalidate=86400',
    );
    const { game, matchCount, indexable, games } = ((await response.json()) as { data: GamesLike })
      .data;
    expect(game).toEqual({
      slug: 'pivot',
      title: 'Title pivot',
      thumbnailUrl: 'https://example.com/pivot.png',
      categories: [
        { slug: 'board-card', name: 'Board & Card' },
        { slug: 'puzzle', name: 'Puzzle' },
      ],
      tags: [
        { slug: 'mahjong', name: 'Mahjong', gameCount: 2 },
        { slug: 'relaxing', name: 'Relaxing', gameCount: 2 },
        { slug: 'tiles', name: 'Tiles', gameCount: 31 },
      ],
    });
    expect(matchCount).toBe(30);
    expect(indexable).toBe(true);
    expect(games).toHaveLength(24);
    expect(games.map(({ slug }) => slug)).toEqual([
      'best-match',
      ...numbered('pivot-match', 29).reverse().slice(0, 23),
    ]);
    const slugs = games.map(({ slug }) => slug);
    for (const left of ['pivot', 'puzzle-only', 'hidden-match', 'broken-match']) {
      expect(slugs).not.toContain(left);
    }
  });

  it('says what each Game shares with it, plus its badge Category and platforms', async () => {
    const { games } = await gamesLike('pivot');

    expect(games[0]).toMatchObject({
      slug: 'best-match',
      title: 'Title best-match',
      category: { slug: 'board-card', name: 'Board & Card' },
      sharedCategories: [
        { slug: 'board-card', name: 'Board & Card' },
        { slug: 'puzzle', name: 'Puzzle' },
      ],
      sharedTags: [
        { slug: 'mahjong', name: 'Mahjong' },
        { slug: 'relaxing', name: 'Relaxing' },
        { slug: 'tiles', name: 'Tiles' },
      ],
      playsOnPhone: true,
      playsOnPc: true,
    });
    expect(games[1]).toMatchObject({
      sharedCategories: [{ slug: 'puzzle', name: 'Puzzle' }],
      sharedTags: [{ slug: 'tiles', name: 'Tiles' }],
      playsOnPhone: false,
    });
  });

  it('orders equal-score matches by 7-day minutes, shows them only from 10 plays, and never lifts a weaker match', async () => {
    const idOf = async (slug: string) =>
      (await prisma.game.findUniqueOrThrow({ where: { slug }, select: { id: true } })).id;
    const stats = async (slug: string, daysAgo: number, plays: number, minutes: number) => ({
      gameId: await idOf(slug),
      date: new Date(Date.now() - daysAgo * dayMs),
      plays,
      minutes,
    });
    await prisma.gameStatsDaily.createMany({
      data: await Promise.all([
        stats('pivot-match-01', 0, 4, 30),
        stats('pivot-match-01', 5, 6, 12),
        stats('pivot-match-10', 1, 9, 900),
        stats('pivot-match-11', 7, 50, 5000),
        stats('pivot-match-04', 2, 400, 99999),
      ]),
    });
    try {
      const { games } = await gamesLike('pivot');

      expect(games.map(({ slug }) => slug)).toEqual([
        'best-match',
        'pivot-match-04',
        'pivot-match-01',
        ...numbered('pivot-match', 29).reverse().slice(0, 21),
      ]);
      const minutes = new Map(games.map(({ slug, minutesThisWeek }) => [slug, minutesThisWeek]));
      expect(minutes.get('best-match')).toBeNull();
      expect(minutes.get('pivot-match-04')).toBe(99999);
      expect(minutes.get('pivot-match-01')).toBe(42);
      expect(minutes.get('pivot-match-10')).toBeNull();
      expect(minutes.get('pivot-match-11')).toBeNull();
    } finally {
      await prisma.gameStatsDaily.deleteMany();
    }
  });

  it('with no play stats every match has a null minutes figure', async () => {
    const { games } = await gamesLike('pivot');

    expect(games.every(({ minutesThisWeek }) => minutesThisWeek === null)).toBe(true);
  });

  it('is not indexable at 7 close matches and indexable at 8', async () => {
    expect(await gamesLike('seven')).toMatchObject({ matchCount: 7, indexable: false });
    expect(await gamesLike('eight')).toMatchObject({ matchCount: 8, indexable: true });
  });

  it('GET /v1/games-like lists by slug, a page at a time, only the Games whose page is indexable', async () => {
    const listed: { slug: string; updatedAt: string }[] = [];
    let cursor: string | null = null;
    do {
      const query: string = cursor === null ? '' : `&cursor=${cursor}`;
      const response = await fetch(`${api.baseUrl}/v1/games-like?limit=7${query}`);
      expect(response.status).toBe(200);
      expect(response.headers.get('cache-control')).toBe(
        'public, max-age=60, s-maxage=300, stale-while-revalidate=86400',
      );
      const page = (await response.json()) as {
        data: { slug: string; updatedAt: string }[];
        meta: { nextCursor: string | null };
      };
      expect(page.data.length).toBeLessThanOrEqual(7);
      listed.push(...page.data);
      cursor = page.meta.nextCursor;
    } while (cursor !== null);

    expect(listed.map(({ slug }) => slug)).toEqual(
      [
        'pivot',
        'best-match',
        ...numbered('pivot-match', 29),
        'eight',
        ...numbered('eight-match', 8),
      ].sort(),
    );
    for (const { updatedAt } of listed) expect(new Date(updatedAt).toISOString()).toBe(updatedAt);
  });

  it('GET /v1/games-like refuses a limit above 500 and a forged cursor', async () => {
    for (const query of ['limit=501', 'cursor=%25%25']) {
      const response = await fetch(`${api.baseUrl}/v1/games-like?${query}`);

      expect(response.status).toBe(400);
      expect(await response.json()).toMatchObject({ error: { code: 'VALIDATION_FAILED' } });
    }
  });

  it.each([
    ['pivot', true],
    ['eight', true],
    ['seven', false],
    ['lonely', false],
  ] as const)(
    'GameDetail.hasGamesLikePage for %s is %s, as indexable says',
    async (slug, expected) => {
      const response = await fetch(`${api.baseUrl}/v1/games/${slug}`);
      const { hasGamesLikePage } = ((await response.json()) as { data: GameDetailSeen }).data;

      expect(hasGamesLikePage).toBe(expected);
      if (slug !== 'lonely') expect((await gamesLike(slug)).indexable).toBe(expected);
    },
  );

  it.each(['no-such-game', 'hidden-pivot', 'broken-pivot', 'lonely'])(
    'answers GAME_NOT_FOUND for %s',
    async (slug) => {
      const response = await fetch(`${api.baseUrl}/v1/games/${slug}/games-like`);

      expect(response.status).toBe(404);
      expect(await response.json()).toMatchObject({ error: { code: 'GAME_NOT_FOUND' } });
    },
  );
});
