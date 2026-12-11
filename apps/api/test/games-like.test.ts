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

describe('GET /v1/games/:slug/games-like', () => {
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

  it('is not indexable at 7 close matches and indexable at 8', async () => {
    expect(await gamesLike('seven')).toMatchObject({ matchCount: 7, indexable: false });
    expect(await gamesLike('eight')).toMatchObject({ matchCount: 8, indexable: true });
  });

  it.each(['no-such-game', 'hidden-pivot', 'broken-pivot', 'lonely'])(
    'answers GAME_NOT_FOUND for %s',
    async (slug) => {
      const response = await fetch(`${api.baseUrl}/v1/games/${slug}/games-like`);

      expect(response.status).toBe(404);
      expect(await response.json()).toMatchObject({ error: { code: 'GAME_NOT_FOUND' } });
    },
  );
});
