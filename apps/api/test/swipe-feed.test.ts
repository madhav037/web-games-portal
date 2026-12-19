import type { INestApplication } from '@nestjs/common';
import { applyMigrations, createPrismaClient, type PrismaClient } from '@wgp/db';
import { syncFeed } from '@wgp/worker/feed-sync';
import { PLAYGAMA, playgamaAdapter } from '@wgp/worker/playgama-source';
import playgamaSample from '@wgp/worker/playgama-sample' with { type: 'json' };
import { Redis } from 'ioredis';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { type StartedApi, startApi, testEnv } from './start-api.js';

interface SwipeGame {
  slug: string;
  title: string;
  embedUrl: string;
  howToPlay: string | null;
  orientation: string | null;
  likedPercent: number | null;
  previewVideoUrl: string | null;
  category: { slug: string; name: string } | null;
}

interface SwipeList {
  data: SwipeGame[];
  meta: { nextCursor: string | null };
}

const swipeSlugs = Array.from({ length: 24 }, (_, index) => `swipe-game-${index + 1}`);

function utcDaysAgo(daysAgo: number): Date {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - daysAgo));
}

describe('GET /v1/swipe-feed', () => {
  let api: StartedApi;
  let prisma: PrismaClient;
  let redis: Redis;
  const gameIds = new Map<string, string>();

  async function feed(): Promise<SwipeList> {
    const response = await fetch(`${api.baseUrl}/v1/swipe-feed`);
    expect(response.status).toBe(200);
    return (await response.json()) as SwipeList;
  }

  const slugs = (list: SwipeList) => list.data.map(({ slug }) => slug);

  async function minutes(stats: Record<string, { daysAgo: number; minutes: number }[]>) {
    await prisma.gameStatsDaily.createMany({
      data: Object.entries(stats).flatMap(([slug, days]) =>
        days.map(({ daysAgo, minutes }) => ({
          gameId: gameIds.get(slug) ?? '',
          date: utcDaysAgo(daysAgo),
          plays: 1,
          minutes,
        })),
      ),
    });
  }

  beforeAll(async () => {
    api = await startApi([], { env: { SWIPE_FEED: 'on' } });
    const databaseUrl = api.postgres.getConnectionUri();
    applyMigrations(databaseUrl);
    prisma = createPrismaClient(databaseUrl);
    redis = new Redis(api.redis.getConnectionUrl());
    await syncFeed(
      prisma,
      PLAYGAMA,
      playgamaAdapter(async () => playgamaSample),
    );
    const playgama = await prisma.feed.findUniqueOrThrow({ where: { name: PLAYGAMA } });
    await prisma.game.createMany({
      data: swipeSlugs.map((slug, index) => ({
        feedId: playgama.id,
        feedGameId: slug,
        slug,
        title: `Swipe Game ${index + 1}`,
        howToPlay: 'Tap to jump.',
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
      where: { slug: { in: swipeSlugs } },
      data: {
        status: 'active',
        hiddenReason: null,
        playsOnPhone: true,
        orientation: 'portrait',
        swipeFeedApproved: null,
      },
    });
    await redis.flushdb();
  });

  afterAll(async () => {
    redis?.disconnect();
    await prisma?.$disconnect();
    await api?.stop();
  });

  const approve = (slugList: string[], approved: boolean | null = true) =>
    prisma.game.updateMany({
      where: { slug: { in: slugList } },
      data: { swipeFeedApproved: approved },
    });

  it('lists approved Games by minutes over the last 7 days, then newest, as SwipeGames', async () => {
    await approve(['swipe-game-1', 'swipe-game-2', 'swipe-game-3', 'swipe-game-4']);
    await prisma.game.update({
      where: { slug: 'swipe-game-4' },
      data: {
        orientation: 'both',
        howToPlayOverride: 'Tap anywhere.',
        previewVideoUrl: 'https://videos.example.test/swipe-game-4.mp4',
        categories: { create: [{ category: { connect: { slug: 'puzzle' } } }] },
      },
    });
    await minutes({
      'swipe-game-1': [
        { daysAgo: 0, minutes: 30 },
        { daysAgo: 7, minutes: 9_000 },
      ],
      'swipe-game-2': [{ daysAgo: 6, minutes: 50 }],
    });

    const response = await fetch(`${api.baseUrl}/v1/swipe-feed`);

    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe(
      'public, max-age=60, s-maxage=300, stale-while-revalidate=86400',
    );
    const list = (await response.json()) as SwipeList;
    expect(slugs(list)).toEqual(['swipe-game-2', 'swipe-game-1', 'swipe-game-4', 'swipe-game-3']);
    expect(list.meta).toEqual({ nextCursor: null });
    expect(list.data[2]).toMatchObject({
      slug: 'swipe-game-4',
      title: 'Swipe Game 4',
      embedUrl: 'https://playgama.com/export/game/swipe-game-4',
      howToPlay: 'Tap anywhere.',
      orientation: 'both',
      likedPercent: null,
      previewVideoUrl: 'https://videos.example.test/swipe-game-4.mp4',
      category: { slug: 'puzzle', name: 'Puzzle' },
    });
    expect(list.data[0]).toMatchObject({ previewVideoUrl: null, category: null });
  });

  it('answers at most 20 Games', async () => {
    await approve(swipeSlugs);

    const list = await feed();

    expect(list.data).toHaveLength(20);
    expect(slugs(list)[0]).toBe('swipe-game-24');
  });

  it('leaves out turned-down, unreviewed, Hidden, landscape-only and desktop-only Games', async () => {
    await approve(swipeSlugs.slice(0, 6));
    await approve(['swipe-game-7'], false);
    await prisma.game.update({
      where: { slug: 'swipe-game-1' },
      data: { status: 'hidden', hiddenReason: 'manual' },
    });
    await prisma.game.update({
      where: { slug: 'swipe-game-2' },
      data: { orientation: 'landscape' },
    });
    await prisma.game.update({ where: { slug: 'swipe-game-3' }, data: { playsOnPhone: false } });
    await prisma.game.update({ where: { slug: 'swipe-game-4' }, data: { orientation: null } });

    expect(slugs(await feed())).toEqual(['swipe-game-6', 'swipe-game-5', 'swipe-game-4']);
  });

  it('drops a Game that leaves the feed even while the list is cached', async () => {
    await approve(['swipe-game-1', 'swipe-game-2']);
    expect(slugs(await feed())).toEqual(['swipe-game-2', 'swipe-game-1']);

    await approve(['swipe-game-2'], false);
    await prisma.game.update({
      where: { slug: 'swipe-game-1' },
      data: { orientation: 'landscape' },
    });

    expect(slugs(await feed())).toEqual([]);
  });

  it('answers an empty page when no Game is approved', async () => {
    expect(await feed()).toEqual({ data: [], meta: { nextCursor: null } });
  });

  describe('with SWIPE_FEED off', () => {
    let off: INestApplication;

    beforeAll(async () => {
      off = await createApp(testEnv(api.postgres.getConnectionUri(), api.redis.getConnectionUrl()));
      await off.listen(0);
    });

    afterAll(async () => {
      await off?.close();
    });

    it('answers 404 NOT_FOUND', async () => {
      await approve(['swipe-game-1']);

      const response = await fetch(`${await off.getUrl()}/v1/swipe-feed`);

      expect(response.status).toBe(404);
      expect(((await response.json()) as { error: { code: string } }).error.code).toBe('NOT_FOUND');
    });
  });
});
