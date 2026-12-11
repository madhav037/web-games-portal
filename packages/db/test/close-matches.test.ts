import { PostgreSqlContainer, type StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  applyMigrations,
  createPrismaClient,
  type GameStatus,
  type PrismaClient,
  rankSimilarGames,
} from '../src/index.js';

const playWindow = { days: 7, minimumPlays: 10 };
const dayMs = 24 * 60 * 60 * 1000;
const utcDaysAgo = (days: number) => new Date(Date.now() - days * dayMs);

interface SeedGame {
  slug: string;
  categories?: string[];
  tags?: string[];
  status?: GameStatus;
  day?: number;
}

const seed: SeedGame[] = [
  { slug: 'target', categories: ['puzzle', 'board-card'], tags: ['a', 'b', 'c', 'd', 'e'] },
  { slug: 'both-categories', categories: ['puzzle', 'board-card'], tags: ['a'], day: 1 },
  { slug: 'category-two-tags', categories: ['puzzle'], tags: ['a', 'b'], day: 2 },
  { slug: 'four-tags', tags: ['a', 'b', 'c', 'd'], day: 1 },
  { slug: 'category-tag-new', categories: ['puzzle'], tags: ['a'], day: 9 },
  { slug: 'category-tag-old', categories: ['puzzle'], tags: ['b'], day: 3 },
  { slug: 'category-only', categories: ['puzzle'], day: 20 },
  { slug: 'three-tags', tags: ['a', 'b', 'c'], day: 21 },
  {
    slug: 'hidden',
    categories: ['puzzle', 'board-card'],
    tags: ['a', 'b'],
    status: 'hidden',
    day: 22,
  },
  {
    slug: 'broken',
    categories: ['puzzle', 'board-card'],
    tags: ['a', 'b'],
    status: 'broken',
    day: 23,
  },
  { slug: 'unrelated', categories: ['arcade'], tags: ['z'], day: 24 },
  { slug: 'puzzle-filler', categories: ['puzzle'], tags: ['z'], day: 25 },
];

describe('rankSimilarGames', () => {
  let postgres: StartedPostgreSqlContainer;
  let prisma: PrismaClient;
  const ids = new Map<string, string>();

  const idOf = (slug: string) => ids.get(slug) ?? '';
  const slugsOf = (games: { id: string }[]) =>
    games.map(({ id }) => [...ids].find(([, gameId]) => gameId === id)?.[0]);

  beforeAll(async () => {
    postgres = await new PostgreSqlContainer('postgres:18-alpine').start();
    applyMigrations(postgres.getConnectionUri());
    prisma = createPrismaClient(postgres.getConnectionUri());
    const feed = await prisma.feed.create({ data: { name: 'test-feed' } });
    const categoryNames: Record<string, string> = {
      puzzle: 'Puzzle',
      'board-card': 'Board & Card',
      arcade: 'Arcade',
    };
    for (const [slug, name] of Object.entries(categoryNames)) {
      await prisma.category.create({ data: { slug, name } });
    }
    for (const slug of ['a', 'b', 'c', 'd', 'e', 'z']) {
      await prisma.tag.create({ data: { slug, name: `Tag ${slug}` } });
    }
    for (const { slug, categories = [], tags = [], status = 'active', day = 0 } of seed) {
      const game = await prisma.game.create({
        data: {
          feedId: feed.id,
          feedGameId: slug,
          slug,
          title: slug,
          embedUrl: `https://example.com/${slug}`,
          thumbnailUrl: `https://example.com/${slug}.png`,
          status,
          hiddenReason: status === 'hidden' ? 'manual' : null,
          publishedAt: new Date(Date.UTC(2026, 0, 1 + day)),
          categories: { create: categories.map((c) => ({ category: { connect: { slug: c } } })) },
          tags: { create: tags.map((t) => ({ tag: { connect: { slug: t } } })) },
        },
      });
      ids.set(slug, game.id);
    }
  });

  afterAll(async () => {
    await prisma?.$disconnect();
    await postgres?.stop();
  });

  it('ranks close matches by score, then newest, leaving out weak, Hidden and broken Games and the Game itself', async () => {
    const { matchCount, games } = await rankSimilarGames(prisma, idOf('target'), {
      limit: 24,
      playWindow,
    });

    expect(matchCount).toBe(5);
    expect(slugsOf(games)).toEqual([
      'both-categories',
      'category-two-tags',
      'category-tag-new',
      'category-tag-old',
      'four-tags',
    ]);
    expect(games.map(({ score }) => score)).toEqual([7, 5, 4, 4, 4]);
  });

  it('reports the true match count when the list is capped', async () => {
    const { matchCount, games } = await rankSimilarGames(prisma, idOf('target'), {
      limit: 2,
      playWindow,
    });

    expect(matchCount).toBe(5);
    expect(slugsOf(games)).toEqual(['both-categories', 'category-two-tags']);
  });

  it('names exactly the shared Categories and the three most specific shared Tags', async () => {
    const { games } = await rankSimilarGames(prisma, idOf('target'), { limit: 24, playWindow });
    const bySlug = new Map(games.map((game, index) => [slugsOf(games)[index], game]));

    expect(bySlug.get('both-categories')).toMatchObject({
      sharedCategories: [
        { slug: 'board-card', name: 'Board & Card' },
        { slug: 'puzzle', name: 'Puzzle' },
      ],
      sharedTags: [{ slug: 'a', name: 'Tag a' }],
    });
    expect(bySlug.get('four-tags')).toMatchObject({
      sharedCategories: [],
      sharedTags: [
        { slug: 'd', name: 'Tag d' },
        { slug: 'c', name: 'Tag c' },
        { slug: 'b', name: 'Tag b' },
      ],
    });
  });

  it('has no close match for a Game that only shares a Category', async () => {
    expect(await rankSimilarGames(prisma, idOf('unrelated'), { limit: 24, playWindow })).toEqual({
      matchCount: 0,
      games: [],
    });
  });

  it('with no minimum score fills up with every other active Game, newest first', async () => {
    const { matchCount, games } = await rankSimilarGames(prisma, idOf('unrelated'), {
      limit: 24,
      minScore: 0,
      playWindow,
    });

    expect(matchCount).toBe(9);
    expect(slugsOf(games).slice(0, 3)).toEqual(['puzzle-filler', 'three-tags', 'category-only']);
    expect(slugsOf(games)).not.toContain('hidden');
    expect(slugsOf(games)).not.toContain('broken');
  });

  it('breaks score ties by 7-day minutes at or over the play minimum, and never lifts a weaker match', async () => {
    const stats = (slug: string, daysAgo: number, plays: number, minutes: number) => ({
      gameId: idOf(slug),
      date: utcDaysAgo(daysAgo),
      plays,
      minutes,
    });
    await prisma.gameStatsDaily.createMany({
      data: [
        stats('category-tag-old', 0, 6, 40),
        stats('category-tag-old', 6, 4, 20),
        stats('four-tags', 1, 9, 5000),
        stats('category-tag-new', 7, 50, 9000),
        stats('category-two-tags', 2, 10, 1),
        stats('both-categories', 3, 0, 0),
      ],
    });
    try {
      const { matchCount, games } = await rankSimilarGames(prisma, idOf('target'), {
        limit: 24,
        playWindow,
      });

      expect(matchCount).toBe(5);
      expect(slugsOf(games)).toEqual([
        'both-categories',
        'category-two-tags',
        'category-tag-old',
        'category-tag-new',
        'four-tags',
      ]);
      expect(games.map(({ minutesThisWeek }) => minutesThisWeek)).toEqual([
        null,
        1,
        60,
        null,
        null,
      ]);
    } finally {
      await prisma.gameStatsDaily.deleteMany();
    }
  });

  it('with no stats every Game has no minutes figure', async () => {
    const { games } = await rankSimilarGames(prisma, idOf('target'), { limit: 24, playWindow });

    expect(games.map(({ minutesThisWeek }) => minutesThisWeek)).toEqual([
      null,
      null,
      null,
      null,
      null,
    ]);
  });
});
