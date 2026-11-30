import type { INestApplicationContext } from '@nestjs/common';
import { PostgreSqlContainer, type StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import { RedisContainer, type StartedRedisContainer } from '@testcontainers/redis';
import { applyMigrations, createPrismaClient, type PrismaClient } from '@wgp/db';
import { BullMqJobQueue } from '@wgp/jobs';
import { Job, Queue, QueueEvents } from 'bullmq';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadEnv } from '../src/common/env.js';
import { createWorker } from '../src/worker.js';

describe('feed-sync job', () => {
  let postgres: StartedPostgreSqlContainer;
  let redis: StartedRedisContainer;
  let worker: INestApplicationContext;
  let jobQueue: BullMqJobQueue;
  let prisma: PrismaClient;
  let feedSyncQueue: Queue;
  let feedSyncEvents: QueueEvents;

  beforeAll(async () => {
    [postgres, redis] = await Promise.all([
      new PostgreSqlContainer('postgres:18-alpine').start(),
      new RedisContainer('redis:8-alpine').start(),
    ]);
    const databaseUrl = postgres.getConnectionUri();
    const connection = { url: redis.getConnectionUrl() };
    applyMigrations(databaseUrl);
    worker = await createWorker(loadEnv({ DATABASE_URL: databaseUrl, REDIS_URL: connection.url }));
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
      status: 'active',
      publishedAt: expect.any(Date),
    });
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
