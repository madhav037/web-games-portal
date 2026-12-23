import { type AddressInfo, createServer } from 'node:net';
import type { INestApplicationContext } from '@nestjs/common';
import { PostgreSqlContainer, type StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import { RedisContainer, type StartedRedisContainer } from '@testcontainers/redis';
import { applyMigrations, createPrismaClient, type PrismaClient } from '@wgp/db';
import { BullMqJobQueue } from '@wgp/jobs';
import { Job, Queue, QueueEvents } from 'bullmq';
import { Redis } from 'ioredis';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadEnv } from '../src/common/env.js';
import { PLAYGAMA, playgamaAdapter } from '../src/feed-sync/playgama-source.js';
import { syncFeed } from '../src/feed-sync/sync-feed.js';
import { queueJob } from '../src/queue-job.js';
import { backfillSiteStats } from '../src/site-stats-rollup/backfill-site-stats.js';
import { rollUpSiteStats } from '../src/site-stats-rollup/roll-up-site-stats.js';
import { createWorker } from '../src/worker.js';
import playgamaSample from './fixtures/playgama-sample.json' with { type: 'json' };

const dayMs = 24 * 60 * 60 * 1000;
const now = new Date('2026-12-22T00:03:00.000Z');
const day = (daysAgo: number, from = now) =>
  new Date(from.getTime() - daysAgo * dayMs).toISOString().slice(0, 10);

describe('the site-stats-rollup job and the site stats backfill', () => {
  let postgres: StartedPostgreSqlContainer;
  let redis: StartedRedisContainer;
  let worker: INestApplicationContext;
  let jobQueue: BullMqJobQueue;
  let prisma: PrismaClient;
  let queue: Queue;
  let events: QueueEvents;
  let metricsUrl: string;
  let gameIds: [string, string];

  beforeAll(async () => {
    [postgres, redis] = await Promise.all([
      new PostgreSqlContainer('postgres:18-alpine').start(),
      new RedisContainer('redis:8-alpine').start(),
    ]);
    const databaseUrl = postgres.getConnectionUri();
    applyMigrations(databaseUrl);
    prisma = createPrismaClient(databaseUrl);
    await syncFeed(
      prisma,
      PLAYGAMA,
      playgamaAdapter(async () => playgamaSample),
    );
    const games = await prisma.game.findMany({ select: { id: true }, take: 2 });
    gameIds = [games[0]?.id ?? '', games[1]?.id ?? ''];
    const port = await new Promise<number>((resolve) => {
      const probe = createServer().listen(0, '127.0.0.1', () => {
        const { port: free } = probe.address() as AddressInfo;
        probe.close(() => resolve(free));
      });
    });
    metricsUrl = `http://127.0.0.1:${port}/metrics`;
    worker = await createWorker(
      loadEnv({
        DATABASE_URL: databaseUrl,
        REDIS_URL: redis.getConnectionUrl(),
        METRICS_PORT: String(port),
      }),
    );
    jobQueue = new BullMqJobQueue(redis.getConnectionUrl(), () => undefined);
    const connection = { url: redis.getConnectionUrl() };
    queue = new Queue('site-stats-rollup', { connection });
    events = new QueueEvents('site-stats-rollup', { connection });
    await events.waitUntilReady();
  });

  afterAll(async () => {
    await worker?.close();
    await jobQueue?.close();
    await Promise.all([queue?.close(), events?.close()]);
    await prisma?.$disconnect();
    await Promise.all([postgres?.stop(), redis?.stop()]);
  });

  beforeEach(async () => {
    await prisma.$executeRaw`TRUNCATE game_stats_daily, site_stats_daily, users CASCADE`;
  });

  async function gameStats(date: string, perGame: [number, number][]): Promise<void> {
    await prisma.gameStatsDaily.createMany({
      data: perGame.map(([plays, minutes], index) => ({
        gameId: gameIds[index] ?? '',
        date: new Date(date),
        plays,
        minutes,
      })),
    });
  }

  const siteRows = async () =>
    (
      await prisma.siteStatsDaily.findMany({
        select: { date: true, plays: true, minutes: true, newAccounts: true, updatedAt: true },
        orderBy: { date: 'asc' },
      })
    ).map(({ date, plays, minutes, newAccounts, updatedAt }) => ({
      date: date.toISOString().slice(0, 10),
      plays: plays === null ? null : Number(plays),
      minutes: minutes === null ? null : Number(minutes),
      newAccounts: newAccounts === null ? null : Number(newAccounts),
      updatedAt,
    }));

  const numbers = async () =>
    (await siteRows()).map(({ date, plays, minutes }) => ({ date, plays, minutes }));

  describe('the rollup', () => {
    it("writes today's and yesterday's Plays and minutes from game_stats_daily, leaves an older day untouched, and a second run changes nothing", async () => {
      await gameStats(day(0), [
        [3, 10],
        [4, 2],
      ]);
      await gameStats(day(1), [[20, 50]]);
      await gameStats(day(2), [[99, 99]]);
      await prisma.siteStatsDaily.create({
        data: { date: new Date(day(2)), plays: 7, minutes: 8 },
      });

      await rollUpSiteStats(prisma, now);
      const afterFirst = await siteRows();
      await rollUpSiteStats(prisma, now);

      expect(await numbers()).toEqual([
        { date: day(2), plays: 7, minutes: 8 },
        { date: day(1), plays: 20, minutes: 50 },
        { date: day(0), plays: 7, minutes: 12 },
      ]);
      expect(afterFirst.map(({ newAccounts }) => newAccounts)).toEqual([null, 0, 0]);
      expect(await siteRows()).toEqual(afterFirst);
    });

    it('writes 0 for a day with no Plays, and the new numbers once Plays come in', async () => {
      await rollUpSiteStats(prisma, now);
      expect(await numbers()).toEqual([
        { date: day(1), plays: 0, minutes: 0 },
        { date: day(0), plays: 0, minutes: 0 },
      ]);

      await gameStats(day(0), [[5, 6]]);
      await rollUpSiteStats(prisma, now);

      expect(await numbers()).toEqual([
        { date: day(1), plays: 0, minutes: 0 },
        { date: day(0), plays: 5, minutes: 6 },
      ]);
    });

    it("sums today's and yesterday's Swipe feed Plays and minutes from game_stats_daily, and a second run changes nothing", async () => {
      await prisma.gameStatsDaily.createMany({
        data: [
          { gameId: gameIds[0], date: new Date(day(0)), plays: 9, swipePlays: 3, swipeMinutes: 4 },
          { gameId: gameIds[1], date: new Date(day(0)), plays: 5, swipePlays: 2, swipeMinutes: 1 },
          { gameId: gameIds[0], date: new Date(day(1)), plays: 1 },
        ],
      });
      const swipeRows = async () =>
        (
          await prisma.siteStatsDaily.findMany({
            select: { date: true, swipePlays: true, swipeMinutes: true, updatedAt: true },
            orderBy: { date: 'asc' },
          })
        ).map(({ date, swipePlays, swipeMinutes, updatedAt }) => ({
          date: date.toISOString().slice(0, 10),
          swipePlays: Number(swipePlays),
          swipeMinutes: Number(swipeMinutes),
          updatedAt,
        }));

      await rollUpSiteStats(prisma, now);
      const first = await swipeRows();
      await rollUpSiteStats(prisma, now);

      expect(
        first.map(({ date, swipePlays, swipeMinutes }) => ({ date, swipePlays, swipeMinutes })),
      ).toEqual([
        { date: day(1), swipePlays: 0, swipeMinutes: 0 },
        { date: day(0), swipePlays: 5, swipeMinutes: 5 },
      ]);
      expect(await swipeRows()).toEqual(first);
    });

    it('runs from the queue against the current time', async () => {
      const today = new Date();
      await gameStats(day(0, today), [[2, 3]]);

      const jobId = await jobQueue.add('site-stats-rollup', { version: 1 });
      await (await Job.fromId(queue, jobId))?.waitUntilFinished(events, 10_000);

      expect(await numbers()).toEqual([
        { date: day(1, today), plays: 0, minutes: 0 },
        { date: day(0, today), plays: 2, minutes: 3 },
      ]);
    });

    it('copies the Voice counters from Redis when run from the queue', async () => {
      const today = day(0, new Date());
      const counters = new Redis(redis.getConnectionUrl());
      try {
        await counters.set(`stats:voice-joins:${today}`, 4);
        await counters.set(`stats:voice-seconds:${today}`, 150);
      } finally {
        counters.disconnect();
      }

      const jobId = await jobQueue.add('site-stats-rollup', { version: 1 });
      await (await Job.fromId(queue, jobId))?.waitUntilFinished(events, 10_000);

      expect(
        await prisma.siteStatsDaily.findUniqueOrThrow({
          where: { date: new Date(today) },
          select: { voiceJoins: true, voiceMinutes: true },
        }),
      ).toEqual({ voiceJoins: 4n, voiceMinutes: 2n });
    });

    it('is scheduled every 5 minutes and queued by hand with pnpm site-stats-rollup', async () => {
      expect(await queue.getJobSchedulers()).toEqual([
        expect.objectContaining({ key: 'site-stats-rollup', pattern: '*/5 * * * *' }),
      ]);

      const messages: string[] = [];
      await queueJob(
        'site-stats-rollup',
        loadEnv({ DATABASE_URL: postgres.getConnectionUri(), REDIS_URL: redis.getConnectionUrl() }),
        jobQueue,
        { log: (message) => messages.push(message) },
      );

      expect(messages).toEqual([expect.stringMatching(/^Queued site-stats-rollup job \S+$/)]);
      const queuedId = messages[0]?.split(' ').at(-1) ?? '';
      await (await Job.fromId(queue, queuedId))?.waitUntilFinished(events, 10_000);
    });

    it('lands in the dead-letter queue after its retries and shows in wgp_queue_dead_letter_jobs', async () => {
      const deadLetters = new Queue('site-stats-rollup-dlq', {
        connection: { url: redis.getConnectionUrl() },
      });
      await prisma.$executeRaw`CREATE FUNCTION refuse_write() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'writes refused'; END $$`;
      await prisma.$executeRaw`CREATE TRIGGER refuse_write BEFORE INSERT ON site_stats_daily FOR EACH ROW EXECUTE FUNCTION refuse_write()`;
      try {
        await jobQueue.add('site-stats-rollup', { version: 1 });
        await vi.waitFor(async () => expect(await deadLetters.getWaitingCount()).toBe(1), {
          timeout: 15_000,
          interval: 250,
        });
        const [deadLetter] = (await deadLetters.getWaiting()).map((job): unknown => job.data);
        expect(deadLetter).toMatchObject({ payload: { version: 1 }, attempts: 3 });
        const body = await (await fetch(metricsUrl)).text();
        expect(body).toContain('wgp_queue_dead_letter_jobs{queue="site-stats-rollup"} 1');
      } finally {
        await prisma.$executeRaw`DROP TRIGGER refuse_write ON site_stats_daily`;
        await prisma.$executeRaw`DROP FUNCTION refuse_write`;
        await deadLetters.drain();
        await deadLetters.close();
      }
    });
  });

  describe('new Accounts and Ratings', () => {
    const at = (iso: string) => new Date(iso);

    async function account(createdAt: string, deletedAt: string | null = null): Promise<string> {
      const { id } = await prisma.user.create({
        data: {
          adultConfirmedAt: at(createdAt),
          createdAt: at(createdAt),
          deletedAt: deletedAt === null ? null : at(deletedAt),
        },
      });
      return id;
    }

    async function rate(userId: string, game: 0 | 1, value: 1 | -1, createdAt: string) {
      await prisma.rating.create({
        data: { userId, gameId: gameIds[game], value, createdAt: at(createdAt) },
      });
    }

    const accountAndRatingRows = async () =>
      (
        await prisma.siteStatsDaily.findMany({
          select: { date: true, newAccounts: true, likes: true, dislikes: true },
          orderBy: { date: 'asc' },
        })
      ).map(({ date, newAccounts, likes, dislikes }) => ({
        date: date.toISOString().slice(0, 10),
        newAccounts: newAccounts === null ? null : Number(newAccounts),
        likes: likes === null ? null : Number(likes),
        dislikes: dislikes === null ? null : Number(dislikes),
      }));

    it("writes today's and yesterday's new Accounts, Likes and Dislikes by UTC creation day, counting a deleted Account", async () => {
      const older = await account('2026-12-20T12:00:00.000Z');
      const yesterday = await account('2026-12-21T23:59:59.999Z');
      const today = await account('2026-12-22T00:00:00.000Z');
      await account('2026-12-22T00:01:00.000Z', '2026-12-22T00:02:00.000Z');
      await rate(older, 0, 1, '2026-12-20T12:00:00.000Z');
      await rate(older, 1, 1, '2026-12-21T08:00:00.000Z');
      await rate(yesterday, 0, -1, '2026-12-21T23:59:59.999Z');
      await rate(yesterday, 1, 1, '2026-12-22T00:00:00.000Z');
      await rate(today, 0, -1, '2026-12-22T00:02:00.000Z');
      await rate(today, 1, -1, '2026-12-22T00:02:30.000Z');

      await rollUpSiteStats(prisma, now);

      expect(await accountAndRatingRows()).toEqual([
        { date: day(1), newAccounts: 1, likes: 1, dislikes: 1 },
        { date: day(0), newAccounts: 2, likes: 1, dislikes: 2 },
      ]);
    });

    it('counts a changed Rating once, on its creation day, by its current value', async () => {
      const player = await account('2026-12-21T08:00:00.000Z');
      await rate(player, 0, 1, '2026-12-21T09:00:00.000Z');
      await rollUpSiteStats(prisma, now);

      await prisma.rating.update({
        where: { userId_gameId: { userId: player, gameId: gameIds[0] } },
        data: { value: -1 },
      });
      await rollUpSiteStats(prisma, now);

      expect(await accountAndRatingRows()).toEqual([
        { date: day(1), newAccounts: 1, likes: 0, dislikes: 1 },
        { date: day(0), newAccounts: 0, likes: 0, dislikes: 0 },
      ]);
    });

    it('counts by UTC day in the rollup and the backfill whatever time zone the database session uses', async () => {
      const url = new URL(postgres.getConnectionUri());
      url.searchParams.set('options', '-c timezone=America/New_York');
      const newYork = createPrismaClient(url.toString());
      try {
        const player = await account('2026-12-21T23:30:00.000Z');
        await account('2026-12-22T00:01:00.000Z');
        await account('2026-12-19T23:30:00.000Z');
        await rate(player, 0, 1, '2026-12-22T02:00:00.000Z');

        await rollUpSiteStats(newYork, now);
        await backfillSiteStats(newYork);

        expect(await accountAndRatingRows()).toEqual([
          { date: '2026-12-19', newAccounts: 1, likes: null, dislikes: null },
          { date: day(1), newAccounts: 1, likes: 0, dislikes: 0 },
          { date: day(0), newAccounts: 1, likes: 1, dislikes: 0 },
        ]);
      } finally {
        await newYork.$disconnect();
      }
    });

    it('backfills new Accounts exactly into empty columns only and leaves Likes and Dislikes empty', async () => {
      await account('2026-12-15T10:00:00.000Z');
      await account('2026-12-15T23:00:00.000Z', '2026-12-16T00:00:00.000Z');
      const rater = await account('2026-12-17T10:00:00.000Z');
      await rate(rater, 0, 1, '2026-12-17T11:00:00.000Z');
      await prisma.siteStatsDaily.createMany({
        data: [
          { date: new Date(day(5)), plays: 1, minutes: 1, newAccounts: 7 },
          { date: new Date(day(4)), plays: 1, minutes: 1 },
        ],
      });

      expect(await backfillSiteStats(prisma)).toEqual({ plays: 0, newAccounts: 2 });

      expect(await accountAndRatingRows()).toEqual([
        { date: '2026-12-15', newAccounts: 2, likes: null, dislikes: null },
        { date: day(5), newAccounts: 7, likes: null, dislikes: null },
        { date: day(4), newAccounts: 0, likes: null, dislikes: null },
      ]);
    });
  });

  describe('the backfill', () => {
    it('fills only the empty Plays and minutes of earlier days, keeps measured numbers, and a second run changes nothing', async () => {
      await gameStats(day(5), [
        [1, 2],
        [3, 4],
      ]);
      await gameStats(day(4), [[10, 20]]);
      await gameStats(day(3), [[30, 40]]);
      await gameStats(day(0), [[50, 60]]);
      await prisma.siteStatsDaily.createMany({
        data: [
          { date: new Date(day(4)), plays: null, minutes: 5, newAccounts: 9 },
          { date: new Date(day(0)), plays: 1, minutes: 1 },
        ],
      });

      expect(await backfillSiteStats(prisma)).toEqual({ plays: 3, newAccounts: 3 });
      const afterFirst = await siteRows();
      expect(await backfillSiteStats(prisma)).toEqual({ plays: 0, newAccounts: 0 });

      expect(
        afterFirst.map(({ date, plays, minutes, newAccounts }) => ({
          date,
          plays,
          minutes,
          newAccounts,
        })),
      ).toEqual([
        { date: day(5), plays: 4, minutes: 6, newAccounts: 0 },
        { date: day(4), plays: 10, minutes: 5, newAccounts: 9 },
        { date: day(3), plays: 30, minutes: 40, newAccounts: 0 },
        { date: day(0), plays: 1, minutes: 1, newAccounts: 0 },
      ]);
      expect(await siteRows()).toEqual(afterFirst);
    });
  });
});
