import type { INestApplicationContext } from '@nestjs/common';
import { PostgreSqlContainer, type StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import { RedisContainer, type StartedRedisContainer } from '@testcontainers/redis';
import { applyMigrations, createPrismaClient, type PrismaClient } from '@wgp/db';
import { BullMqJobQueue } from '@wgp/jobs';
import { Job, Queue, QueueEvents } from 'bullmq';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadEnv } from '../src/common/env.js';
import type { PlaygamaEntry } from '../src/feed-sync/playgama-source.js';
import { createWorker } from '../src/worker.js';
import playgamaSample from './fixtures/playgama-sample.json' with { type: 'json' };

function playgamaEntry(id: string, overrides: Partial<PlaygamaEntry> = {}): PlaygamaEntry {
  return {
    id,
    slug: `game-${id}`,
    title: `Game ${id}`,
    description: `About Game ${id}`,
    howToPlayText: `Play Game ${id}`,
    gameURL: `https://playgama.com/export/game/game-${id}`,
    images: [
      `https://static.playgama.com/game-${id}/big.png`,
      `https://static.playgama.com/game-${id}/icon.png`,
    ],
    mobileReady: ['For Android', 'For IOS', 'For Desktop'],
    inGamePurchases: 'No',
    screenOrientation: { horizontal: true, vertical: true },
    ...overrides,
  };
}

describe('feed-sync job', () => {
  let postgres: StartedPostgreSqlContainer;
  let redis: StartedRedisContainer;
  let worker: INestApplicationContext;
  let jobQueue: BullMqJobQueue;
  let prisma: PrismaClient;
  let feedSyncQueue: Queue;
  let feedSyncEvents: QueueEvents;
  let catalog: PlaygamaEntry[];

  beforeAll(async () => {
    [postgres, redis] = await Promise.all([
      new PostgreSqlContainer('postgres:18-alpine').start(),
      new RedisContainer('redis:8-alpine').start(),
    ]);
    const databaseUrl = postgres.getConnectionUri();
    const connection = { url: redis.getConnectionUrl() };
    applyMigrations(databaseUrl);
    worker = await createWorker(loadEnv({ DATABASE_URL: databaseUrl, REDIS_URL: connection.url }), {
      Playgama: async () => catalog,
    });
    jobQueue = new BullMqJobQueue(connection.url, () => undefined);
    prisma = createPrismaClient(databaseUrl);
    feedSyncQueue = new Queue('feed-sync', { connection });
    feedSyncEvents = new QueueEvents('feed-sync', { connection });
    await feedSyncEvents.waitUntilReady();
  });

  afterAll(async () => {
    await worker?.close();
    await jobQueue?.close();
    await feedSyncQueue?.close();
    await feedSyncEvents?.close();
    await prisma?.$disconnect();
    await Promise.all([postgres?.stop(), redis?.stop()]);
  });

  beforeEach(async () => {
    await prisma.$executeRaw`TRUNCATE games, feeds`;
    catalog = playgamaSample;
  });

  async function syncFeed(feedName: string): Promise<void> {
    const jobId = await jobQueue.add('feed-sync', { version: 1, feedName });
    const job = await Job.fromId(feedSyncQueue, jobId);
    await job?.waitUntilFinished(feedSyncEvents, 10_000);
  }

  it('fills the Catalog with the Playgama Feed and its Games', async () => {
    await syncFeed('Playgama');

    const feeds = await prisma.feed.findMany({ include: { games: true } });
    expect(feeds).toHaveLength(1);
    expect(feeds[0]?.name).toBe('Playgama');
    expect(feeds[0]?.games.map((game) => game.slug).sort()).toEqual([
      'backgammon',
      'find-the-frog-hidden-objects',
      'golf-orbit',
      'mahjong-lines',
      'master-chess',
      'nuts-puzzle-sort-by-color',
      'solitaire-the-collection',
      'sudoku-online',
      'tile-valley',
      'word-finder',
    ]);
    expect(await prisma.game.findUnique({ where: { slug: 'mahjong-lines' } })).toMatchObject({
      feedGameId: '118432',
      title: 'Mahjong Lines',
      embedUrl: 'https://playgama.com/export/game/mahjong-lines',
      thumbnailUrl:
        'https://static.playgama.com/p-img/pg/mahjong-lines/big_preview/96269817997541b48d15ed462ff66d47?width=448',
      description: expect.stringMatching(/^Mahjong Lines is an engaging logic puzzle game/),
      howToPlay: expect.stringMatching(/^The rules of Mahjong Lines are simple and intuitive/),
      orientation: 'portrait',
      playsOnPhone: true,
      playsOnPc: true,
      hasInGamePurchases: false,
      status: 'active',
      publishedAt: expect.any(Date),
    });
  });

  it('records orientation, phone, PC and in-game purchase details from each entry', async () => {
    catalog = [
      playgamaEntry('1', {
        mobileReady: ['For IOS'],
        screenOrientation: { horizontal: true, vertical: false },
        inGamePurchases: 'Yes',
      }),
      playgamaEntry('2', {
        mobileReady: ['For Android'],
        screenOrientation: { horizontal: false, vertical: true },
      }),
      playgamaEntry('3', {
        description: undefined,
        howToPlayText: undefined,
        mobileReady: ['For Desktop'],
        screenOrientation: { horizontal: false, vertical: false },
      }),
    ];

    await syncFeed('Playgama');

    const details = await prisma.game.findMany({
      orderBy: { feedGameId: 'asc' },
      select: {
        feedGameId: true,
        description: true,
        howToPlay: true,
        orientation: true,
        playsOnPhone: true,
        playsOnPc: true,
        hasInGamePurchases: true,
      },
    });
    expect(details).toEqual([
      {
        feedGameId: '1',
        description: 'About Game 1',
        howToPlay: 'Play Game 1',
        orientation: 'landscape',
        playsOnPhone: true,
        playsOnPc: false,
        hasInGamePurchases: true,
      },
      {
        feedGameId: '2',
        description: 'About Game 2',
        howToPlay: 'Play Game 2',
        orientation: 'portrait',
        playsOnPhone: true,
        playsOnPc: false,
        hasInGamePurchases: false,
      },
      {
        feedGameId: '3',
        description: null,
        howToPlay: null,
        orientation: null,
        playsOnPhone: false,
        playsOnPc: true,
        hasInGamePurchases: false,
      },
    ]);
  });

  it('overwrites the details Playgama changed but never the slug', async () => {
    catalog = [playgamaEntry('1', { title: 'Space Race' })];
    await syncFeed('Playgama');

    catalog = [
      playgamaEntry('1', {
        title: 'Space Race Deluxe',
        description: 'New description',
        howToPlayText: 'New rules',
        gameURL: 'https://playgama.com/export/game/space-race-deluxe',
        images: ['https://static.playgama.com/space-race-deluxe/big.png'],
        mobileReady: ['For Desktop'],
        inGamePurchases: 'Yes',
        screenOrientation: { horizontal: false, vertical: true },
      }),
    ];
    await syncFeed('Playgama');

    expect(await prisma.game.findMany()).toEqual([
      expect.objectContaining({
        slug: 'space-race',
        title: 'Space Race Deluxe',
        description: 'New description',
        howToPlay: 'New rules',
        embedUrl: 'https://playgama.com/export/game/space-race-deluxe',
        thumbnailUrl: 'https://static.playgama.com/space-race-deluxe/big.png',
        orientation: 'portrait',
        playsOnPhone: false,
        playsOnPc: true,
        hasInGamePurchases: true,
      }),
    ]);
  });

  it('publishes first-run Games one millisecond apart in Playgama newest-first order', async () => {
    await syncFeed('Playgama');

    const games = await prisma.game.findMany({ orderBy: { publishedAt: 'desc' } });
    expect(games.map((game) => game.feedGameId)).toEqual([
      '118432',
      '117445',
      '118123',
      '86262',
      '118618',
      '123572',
      '99734',
      '98051',
      '125590',
      '117406',
    ]);
    const gaps = games
      .slice(1)
      .map(
        (game, index) => (games[index]?.publishedAt.getTime() ?? 0) - game.publishedAt.getTime(),
      );
    expect(gaps).toEqual(Array.from({ length: 9 }, () => 1));
  });

  it('publishes a Game added on a later run at the time it was first seen', async () => {
    await syncFeed('Playgama');
    const latestBefore = await prisma.game.findFirstOrThrow({ orderBy: { publishedAt: 'desc' } });
    const secondRunStart = new Date();

    catalog = [playgamaEntry('200000'), ...playgamaSample];
    await syncFeed('Playgama');

    const added = await prisma.game.findFirstOrThrow({ where: { feedGameId: '200000' } });
    expect(added.publishedAt.getTime()).toBeGreaterThanOrEqual(secondRunStart.getTime());
    expect(added.publishedAt.getTime()).toBeGreaterThan(latestBefore.publishedAt.getTime());
    expect(
      await prisma.game.findFirstOrThrow({ where: { feedGameId: latestBefore.feedGameId } }),
    ).toEqual(latestBefore);
  });

  it('leaves the Catalog unchanged when the Feed is synced again', async () => {
    await syncFeed('Playgama');
    const before = await prisma.game.findMany({ orderBy: { id: 'asc' } });

    await syncFeed('Playgama');

    expect(before).toHaveLength(10);
    expect(await prisma.game.findMany({ orderBy: { id: 'asc' } })).toEqual(before);
  });

  it('gives a Game the next free slug when another Game already has its title slug', async () => {
    const otherFeed = await prisma.feed.create({ data: { name: 'Other Feed' } });
    for (const [feedGameId, slug] of [
      ['1', 'backgammon'],
      ['2', 'golf-orbit'],
      ['3', 'golf-orbit-2'],
    ]) {
      await prisma.game.create({
        data: {
          feedId: otherFeed.id,
          feedGameId,
          slug,
          title: 'Other Game',
          embedUrl: 'https://example.com/game',
          thumbnailUrl: 'https://example.com/game.png',
          publishedAt: new Date(),
        },
      });
    }

    await syncFeed('Playgama');

    const playgamaSlug = async (feedGameId: string) =>
      (
        await prisma.game.findFirstOrThrow({
          where: { feedGameId, feed: { name: 'Playgama' } },
        })
      ).slug;
    expect(await playgamaSlug('98051')).toBe('backgammon-2');
    expect(await playgamaSlug('117406')).toBe('golf-orbit-3');
  });

  it('keeps a hidden Game hidden, with its slug, when the Feed is synced again', async () => {
    await syncFeed('Playgama');
    const hidden = await prisma.game.update({
      where: { slug: 'mahjong-lines' },
      data: { status: 'hidden', slug: 'mahjong-lines-classic', title: 'Old Title' },
    });

    await syncFeed('Playgama');

    expect(await prisma.game.findUniqueOrThrow({ where: { id: hidden.id } })).toMatchObject({
      status: 'hidden',
      slug: 'mahjong-lines-classic',
      title: 'Mahjong Lines',
      publishedAt: hidden.publishedAt,
    });
  });

  it('schedules a Playgama feed-sync every night at 03:00 UTC', async () => {
    expect(await feedSyncQueue.getJobSchedulers()).toEqual([
      expect.objectContaining({
        pattern: '0 3 * * *',
        tz: 'UTC',
        template: {
          data: { version: 1, feedName: 'Playgama' },
          opts: expect.objectContaining({
            attempts: 3,
            backoff: { type: 'exponential', delay: 1_000 },
          }),
        },
      }),
    ]);
  });

  it('moves a feed-sync job that keeps failing to the dead-letter queue with its payload', async () => {
    const deadLetters = new Queue('feed-sync-dlq', {
      connection: { url: redis.getConnectionUrl() },
    });
    try {
      await jobQueue.add('feed-sync', { version: 1, feedName: 'Unknown Feed' });

      await vi.waitFor(async () => expect(await deadLetters.getWaitingCount()).toBe(1), {
        timeout: 15_000,
        interval: 250,
      });
      const [deadLetter] = await deadLetters.getWaiting();
      expect(deadLetter?.data).toEqual({
        payload: { version: 1, feedName: 'Unknown Feed' },
        lastError: 'No source for Feed "Unknown Feed"',
        attempts: 3,
      });
      expect(await prisma.game.count()).toBe(0);
    } finally {
      await deadLetters.close();
    }
  }, 20_000);
});
