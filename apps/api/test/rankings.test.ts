import { applyMigrations, createPrismaClient, type PrismaClient } from '@wgp/db';
import { syncFeed } from '@wgp/worker/feed-sync';
import { PLAYGAMA, playgamaAdapter } from '@wgp/worker/playgama-source';
import playgamaSample from '@wgp/worker/playgama-sample' with { type: 'json' };
import { Redis } from 'ioredis';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { type StartedApi, startApi } from './start-api.js';

interface RankedGame {
  slug: string;
  title: string;
  featured: boolean;
  plays: number;
  minutes: number;
}

interface RankedList {
  data: RankedGame[];
  meta: { nextCursor: string | null };
}

interface DayStats {
  daysAgo: number;
  plays: number;
  minutes?: number;
}

const rankedSlugs = Array.from({ length: 10 }, (_, index) => `ranked-game-${index + 1}`);

function utcDaysAgo(daysAgo: number): Date {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - daysAgo));
}

describe('Popular and Trending rankings over HTTP', () => {
  let api: StartedApi;
  let prisma: PrismaClient;
  let redis: Redis;
  const gameIds = new Map<string, string>();

  async function getList(path: string): Promise<RankedList> {
    const response = await fetch(`${api.baseUrl}/v1/${path}`);
    expect(response.status).toBe(200);
    return (await response.json()) as RankedList;
  }

  async function seed(stats: Record<string, DayStats[]>): Promise<void> {
    await prisma.gameStatsDaily.createMany({
      data: Object.entries(stats).flatMap(([slug, days]) =>
        days.map(({ daysAgo, plays, minutes = 0 }) => ({
          gameId: gameIds.get(slug) ?? '',
          date: utcDaysAgo(daysAgo),
          plays,
          minutes,
        })),
      ),
    });
  }

  const slugs = (list: RankedList) => list.data.map(({ slug }) => slug);

  beforeAll(async () => {
    api = await startApi();
    const databaseUrl = api.postgres.getConnectionUri();
    applyMigrations(databaseUrl);
    prisma = createPrismaClient(databaseUrl);
    redis = new Redis(api.redis.getConnectionUrl());
    await syncFeed(
      prisma,
      PLAYGAMA,
      playgamaAdapter(async () => playgamaSample),
    );
    const feed = await prisma.feed.findUniqueOrThrow({ where: { name: PLAYGAMA } });
    await prisma.game.createMany({
      data: rankedSlugs.map((slug, index) => ({
        feedId: feed.id,
        feedGameId: slug,
        slug,
        title: `Ranked Game ${index + 1}`,
        embedUrl: `https://playgama.com/export/game/${slug}`,
        thumbnailUrl: `https://static.playgama.com/${slug}.png`,
        publishedAt: new Date(Date.UTC(2026, 0, 1 + index)),
      })),
    });
    for (const { id, slug } of await prisma.game.findMany({ select: { id: true, slug: true } })) {
      gameIds.set(slug, id);
    }
  });

  beforeEach(async () => {
    await prisma.gameStatsDaily.deleteMany();
    await prisma.game.updateMany({
      where: { slug: { in: rankedSlugs } },
      data: { status: 'active', hiddenReason: null },
    });
    await redis.flushdb();
  });

  afterAll(async () => {
    redis?.disconnect();
    await prisma?.$disconnect();
    await api?.stop();
  });

  describe('GET /v1/popular-games', () => {
    it('ranks by minutes over the last 7 days, then plays, then newest', async () => {
      await seed({
        'ranked-game-1': [
          { daysAgo: 0, plays: 10, minutes: 300 },
          { daysAgo: 6, plays: 10, minutes: 300 },
          { daysAgo: 7, plays: 100, minutes: 9_000 },
        ],
        'ranked-game-2': [{ daysAgo: 1, plays: 40, minutes: 500 }],
        'ranked-game-3': [{ daysAgo: 2, plays: 20, minutes: 500 }],
        'ranked-game-4': [{ daysAgo: 3, plays: 20, minutes: 400 }],
        'ranked-game-5': [{ daysAgo: 3, plays: 20, minutes: 400 }],
        'ranked-game-6': [{ daysAgo: 4, plays: 12, minutes: 100 }],
        'ranked-game-7': [{ daysAgo: 5, plays: 9, minutes: 5_000 }],
      });

      const list = await getList('popular-games');

      expect(slugs(list)).toEqual([
        'ranked-game-1',
        'ranked-game-2',
        'ranked-game-3',
        'ranked-game-5',
        'ranked-game-4',
        'ranked-game-6',
      ]);
      expect(list.meta).toEqual({ nextCursor: null });
      expect(list.data[0]).toMatchObject({
        slug: 'ranked-game-1',
        title: 'Ranked Game 1',
        embedUrl: 'https://playgama.com/export/game/ranked-game-1',
        thumbnailUrl: 'https://static.playgama.com/ranked-game-1.png',
        featured: false,
        plays: 20,
        minutes: 600,
      });
    });

    it('returns an empty list when fewer than 6 Games reach 10 plays', async () => {
      await seed({
        'ranked-game-1': [{ daysAgo: 0, plays: 50, minutes: 500 }],
        'ranked-game-2': [{ daysAgo: 0, plays: 50, minutes: 400 }],
        'ranked-game-3': [{ daysAgo: 0, plays: 50, minutes: 300 }],
        'ranked-game-4': [{ daysAgo: 0, plays: 50, minutes: 200 }],
        'ranked-game-5': [{ daysAgo: 0, plays: 50, minutes: 100 }],
        'ranked-game-6': [{ daysAgo: 0, plays: 9, minutes: 900 }],
      });

      expect(await getList('popular-games')).toEqual({ data: [], meta: { nextCursor: null } });
    });

    it('honours limit and rejects one outside 1 to 24', async () => {
      await seed(
        Object.fromEntries(
          rankedSlugs.map((slug, index) => [
            slug,
            [{ daysAgo: 0, plays: 10, minutes: 100 - index }],
          ]),
        ),
      );

      expect(slugs(await getList('popular-games?limit=2'))).toEqual([
        'ranked-game-1',
        'ranked-game-2',
      ]);
      expect((await getList('popular-games')).data).toHaveLength(10);
      for (const limit of ['0', '25', 'many']) {
        const response = await fetch(`${api.baseUrl}/v1/popular-games?limit=${limit}`);
        expect(response.status).toBe(400);
        expect(await response.json()).toMatchObject({ error: { code: 'VALIDATION_FAILED' } });
      }
    });
  });

  describe('GET /v1/trending-games', () => {
    it('ranks by plays in the last 2 days against the 14 days before, then plays, then newest', async () => {
      const steadyBaseline = Array.from({ length: 14 }, (_, index) => ({
        daysAgo: index + 2,
        plays: 50,
      }));
      await seed({
        'ranked-game-1': [
          { daysAgo: 0, plays: 60, minutes: 30 },
          { daysAgo: 1, plays: 60, minutes: 30 },
          ...steadyBaseline,
        ],
        'ranked-game-2': [{ daysAgo: 0, plays: 40 }],
        'ranked-game-3': [{ daysAgo: 1, plays: 30 }],
        'ranked-game-4': [{ daysAgo: 0, plays: 30 }],
        'ranked-game-5': [
          { daysAgo: 0, plays: 25 },
          { daysAgo: 16, plays: 1_000 },
        ],
        'ranked-game-6': [
          { daysAgo: 1, plays: 20 },
          { daysAgo: 2, plays: 70 },
        ],
        'ranked-game-7': [{ daysAgo: 0, plays: 19 }],
        'ranked-game-8': [{ daysAgo: 2, plays: 500 }],
      });

      const list = await getList('trending-games');

      expect(slugs(list)).toEqual([
        'ranked-game-2',
        'ranked-game-4',
        'ranked-game-3',
        'ranked-game-5',
        'ranked-game-6',
        'ranked-game-1',
      ]);
      expect(list.meta).toEqual({ nextCursor: null });
      expect(list.data.at(-1)).toMatchObject({ slug: 'ranked-game-1', plays: 120, minutes: 60 });
    });

    it('returns an empty list when fewer than 6 Games reach 20 plays', async () => {
      await seed(
        Object.fromEntries(
          rankedSlugs.map((slug, index) => [slug, [{ daysAgo: 0, plays: index < 5 ? 20 : 19 }]]),
        ),
      );

      expect(await getList('trending-games')).toEqual({ data: [], meta: { nextCursor: null } });
    });
  });

  describe('caching', () => {
    const sixPopular = Object.fromEntries(
      rankedSlugs
        .slice(0, 7)
        .map((slug, index) => [slug, [{ daysAgo: 0, plays: 30, minutes: 100 - index }]]),
    );

    it('serves a second call from Redis without ranking again', async () => {
      await seed(sixPopular);
      const first = await getList('popular-games');
      const firstTrending = await getList('trending-games');

      await prisma.gameStatsDaily.deleteMany();

      expect(await getList('popular-games')).toEqual(first);
      expect(await getList('trending-games')).toEqual(firstTrending);
      expect(first.data).toHaveLength(7);
      expect(await redis.ttl('rankings:popular:12')).toBeGreaterThan(290);
    });

    it('keeps a separate list per limit', async () => {
      await seed(sixPopular);
      expect(slugs(await getList('popular-games?limit=1'))).toEqual(['ranked-game-1']);
      expect(await getList('popular-games')).toMatchObject({ data: { length: 7 } });
    });

    it('never shows Hidden or broken Games, even from a cached list', async () => {
      await seed({ ...sixPopular, 'ranked-game-8': [{ daysAgo: 0, plays: 30, minutes: 1 }] });
      await prisma.game.update({
        where: { slug: 'ranked-game-8' },
        data: { status: 'hidden', hiddenReason: 'manual' },
      });
      const before = slugs(await getList('popular-games'));
      expect(before).not.toContain('ranked-game-8');
      expect(before).toContain('ranked-game-1');

      await prisma.game.update({
        where: { slug: 'ranked-game-1' },
        data: { status: 'hidden', hiddenReason: 'manual' },
      });
      await prisma.game.update({ where: { slug: 'ranked-game-2' }, data: { status: 'broken' } });
      const after = slugs(await getList('popular-games'));

      expect(after).toEqual(
        before.filter((slug) => !['ranked-game-1', 'ranked-game-2'].includes(slug)),
      );
    });
  });
});
