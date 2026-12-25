import { randomUUID } from 'node:crypto';
import type { INestApplicationContext } from '@nestjs/common';
import { PostgreSqlContainer, type StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import { RedisContainer, type StartedRedisContainer } from '@testcontainers/redis';
import { applyMigrations, createPrismaClient, type PrismaClient } from '@wgp/db';
import {
  BullMqJobQueue,
  type JobName,
  type JobPayloads,
  type PlayEvent,
  type PlayEventsPayloadV1,
} from '@wgp/jobs';
import { Job, Queue, QueueEvents } from 'bullmq';
import { Redis } from 'ioredis';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { loadEnv } from '../src/common/env.js';
import { PLAYGAMA, playgamaAdapter } from '../src/feed-sync/playgama-source.js';
import { syncFeed } from '../src/feed-sync/sync-feed.js';
import { deleteOldPlayEvents } from '../src/play-events-retention/delete-old-play-events.js';
import { insertPlayEvents } from '../src/play-events/insert-play-events.js';
import { rollUpStats } from '../src/stats-rollup/roll-up-stats.js';
import { markLateDay, settlePastDays } from '../src/stats-rollup/unsettled-days.js';
import { createWorker } from '../src/worker.js';
import playgamaSample from './fixtures/playgama-sample.json' with { type: 'json' };

const playStart = (gameSlug: string, viewId = randomUUID(), seq = 0): PlayEvent => ({
  type: 'play_start',
  gameSlug,
  viewId,
  seq,
});

const playTime = (
  gameSlug: string,
  viewId: string,
  seq: number,
  durationMs: number,
): PlayEvent => ({
  type: 'play_time',
  gameSlug,
  viewId,
  seq,
  durationMs,
});

describe('play events and the stats rollup', () => {
  let postgres: StartedPostgreSqlContainer;
  let redis: StartedRedisContainer;
  let worker: INestApplicationContext;
  let jobQueue: BullMqJobQueue;
  let prisma: PrismaClient;
  const queues: Queue[] = [];
  const queueEvents = new Map<JobName, QueueEvents>();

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
    worker = await createWorker(
      loadEnv({ DATABASE_URL: databaseUrl, REDIS_URL: redis.getConnectionUrl() }),
      { [PLAYGAMA]: async () => playgamaSample },
    );
    jobQueue = new BullMqJobQueue(redis.getConnectionUrl(), () => undefined);
    for (const name of ['play-events', 'stats-rollup', 'play-events-retention'] as const) {
      const connection = { url: redis.getConnectionUrl() };
      const events = new QueueEvents(name, { connection });
      await events.waitUntilReady();
      queueEvents.set(name, events);
      queues.push(new Queue(name, { connection }));
    }
  });

  afterAll(async () => {
    await worker?.close();
    await jobQueue?.close();
    await Promise.all([...queues, ...queueEvents.values()].map((closable) => closable.close()));
    await prisma?.$disconnect();
    await Promise.all([postgres?.stop(), redis?.stop()]);
  });

  beforeEach(async () => {
    await prisma.$executeRaw`TRUNCATE play_events, game_stats_daily, site_stats_daily`;
  });

  async function run<N extends 'play-events' | 'stats-rollup' | 'play-events-retention'>(
    name: N,
    payload: JobPayloads[N],
  ): Promise<void> {
    const jobId = await jobQueue.add(name, payload);
    const queue = queues.find((candidate) => candidate.name === name);
    const events = queueEvents.get(name);
    if (!queue || !events) throw new Error(`No test queue for ${name}`);
    const job = await Job.fromId(queue, jobId);
    await job?.waitUntilFinished(events, 10_000);
  }

  const storedEvents = () =>
    prisma.playEvent.findMany({
      select: { ts: true, type: true, viewId: true, seq: true, durationMs: true, game: true },
      orderBy: [{ viewId: 'asc' }, { seq: 'asc' }],
    });

  const statsRows = () =>
    prisma.gameStatsDaily.findMany({
      select: {
        game: { select: { slug: true } },
        date: true,
        plays: true,
        minutes: true,
        updatedAt: true,
      },
      orderBy: [{ date: 'asc' }, { game: { slug: 'asc' } }],
    });

  const summary = async () =>
    (await statsRows()).map(({ game, date, plays, minutes }) => ({
      slug: game.slug,
      date: date.toISOString().slice(0, 10),
      plays: Number(plays),
      minutes: Number(minutes),
    }));

  async function insertEvents(receivedAt: string, events: PlayEvent[]): Promise<void> {
    await run('play-events', { version: 1, receivedAt, events });
  }

  describe('the play-events job', () => {
    it('stores its events at the time the API received them and drops unknown slugs', async () => {
      const viewId = randomUUID();
      const payload: PlayEventsPayloadV1 = {
        version: 1,
        receivedAt: '2026-12-10T08:00:00.000Z',
        events: [
          playStart('golf-orbit', viewId),
          { type: 'play_time', gameSlug: 'golf-orbit', viewId, seq: 1, durationMs: 60_000 },
          playStart('no-such-game'),
        ],
      };

      await run('play-events', payload);

      const stored = await storedEvents();
      expect(
        stored.map(({ ts, type, seq, durationMs, game, viewId: storedView }) => ({
          ts: ts.toISOString(),
          type,
          slug: game.slug,
          viewId: storedView,
          seq: Number(seq),
          durationMs: durationMs === null ? null : Number(durationMs),
        })),
      ).toEqual([
        {
          ts: payload.receivedAt,
          type: 'play_start',
          slug: 'golf-orbit',
          viewId,
          seq: 0,
          durationMs: null,
        },
        {
          ts: payload.receivedAt,
          type: 'play_time',
          slug: 'golf-orbit',
          viewId,
          seq: 1,
          durationMs: 60_000,
        },
      ]);
    });

    it('stores the Swipe feed source, and no source for events sent without one', async () => {
      await insertEvents('2026-12-10T08:00:00.000Z', [
        { ...playStart('golf-orbit'), source: 'swipe' },
        playStart('master-chess'),
      ]);

      const stored = await prisma.playEvent.findMany({
        select: { source: true, game: { select: { slug: true } } },
        orderBy: { game: { slug: 'asc' } },
      });
      expect(stored.map(({ source, game }) => ({ slug: game.slug, source }))).toEqual([
        { slug: 'golf-orbit', source: 'swipe' },
        { slug: 'master-chess', source: null },
      ]);
    });

    it('inserts nothing new when the same job runs twice', async () => {
      const payload: PlayEventsPayloadV1 = {
        version: 1,
        receivedAt: '2026-12-10T08:00:00.000Z',
        events: [playStart('golf-orbit'), playStart('master-chess')],
      };

      await run('play-events', payload);
      const first = await storedEvents();
      await run('play-events', payload);

      expect(await storedEvents()).toEqual(first);
      expect(first).toHaveLength(2);
    });

    it('stores nothing for a batch of unknown slugs', async () => {
      await insertEvents('2026-12-10T08:00:00.000Z', [playStart('no-such-game')]);

      expect(await storedEvents()).toEqual([]);
    });
  });

  describe('the stats-rollup job', () => {
    it('counts plays per Game per UTC day', async () => {
      await insertEvents(new Date().toISOString(), [
        playStart('golf-orbit'),
        playStart('golf-orbit'),
        playStart('master-chess'),
      ]);

      await run('stats-rollup', { version: 1 });

      const today = new Date().toISOString().slice(0, 10);
      expect(await summary()).toEqual([
        { slug: 'golf-orbit', date: today, plays: 2, minutes: 0 },
        { slug: 'master-chess', date: today, plays: 1, minutes: 0 },
      ]);
    });

    it('changes nothing when it runs twice', async () => {
      await insertEvents('2026-03-01T12:00:00.000Z', [playStart('golf-orbit')]);
      const now = new Date('2026-03-01T12:30:00.000Z');

      await rollUpStats(prisma, now);
      const first = await statsRows();
      await rollUpStats(prisma, now);

      expect(await statsRows()).toEqual(first);
      expect(first).toHaveLength(1);
    });

    it('sets the absolute count, so late events correct the day', async () => {
      const now = new Date('2026-03-01T12:30:00.000Z');
      await insertEvents('2026-03-01T12:00:00.000Z', [playStart('golf-orbit')]);
      await rollUpStats(prisma, now);
      await insertEvents('2026-03-01T12:10:00.000Z', [playStart('golf-orbit')]);

      await rollUpStats(prisma, now);

      expect(await summary()).toEqual([
        { slug: 'golf-orbit', date: '2026-03-01', plays: 2, minutes: 0 },
      ]);
    });

    it("sets minutes from the day's play_time durations, rounded down to whole minutes", async () => {
      const golfView = randomUUID();
      const chessView = randomUUID();
      await insertEvents('2026-03-01T12:00:00.000Z', [
        playStart('golf-orbit', golfView),
        playTime('golf-orbit', golfView, 1, 60_000),
        playTime('golf-orbit', golfView, 2, 60_000),
        playTime('golf-orbit', golfView, 3, 59_999),
        playStart('master-chess', chessView),
        playTime('master-chess', chessView, 1, 59_999),
      ]);
      await insertEvents('2026-02-28T23:59:00.000Z', [
        playTime('golf-orbit', randomUUID(), 1, 60_000),
      ]);

      await rollUpStats(prisma, new Date('2026-03-01T12:30:00.000Z'));

      expect(await summary()).toEqual([
        { slug: 'golf-orbit', date: '2026-03-01', plays: 1, minutes: 2 },
        { slug: 'master-chess', date: '2026-03-01', plays: 1, minutes: 0 },
      ]);
    });

    it('updates minutes from late play_time events and changes nothing when run twice', async () => {
      const viewId = randomUUID();
      const now = new Date('2026-03-01T12:30:00.000Z');
      await insertEvents('2026-03-01T12:00:00.000Z', [
        playStart('golf-orbit', viewId),
        playTime('golf-orbit', viewId, 1, 45_000),
      ]);
      await rollUpStats(prisma, now);
      await insertEvents('2026-03-01T12:01:00.000Z', [playTime('golf-orbit', viewId, 2, 30_000)]);

      await rollUpStats(prisma, now);
      const first = await statsRows();
      await rollUpStats(prisma, now);

      expect(await statsRows()).toEqual(first);
      expect(await summary()).toEqual([
        { slug: 'golf-orbit', date: '2026-03-01', plays: 1, minutes: 1 },
      ]);
    });

    it('counts Swipe feed Plays and minutes beside the unchanged totals, and a second run changes nothing', async () => {
      const swipeView = randomUUID();
      const pageView = randomUUID();
      const now = new Date('2026-03-01T12:30:00.000Z');
      await insertEvents('2026-03-01T12:00:00.000Z', [
        { ...playStart('golf-orbit', swipeView), source: 'swipe' },
        { ...playTime('golf-orbit', swipeView, 1, 60_000), source: 'swipe' },
        { ...playTime('golf-orbit', swipeView, 2, 60_000), source: 'swipe' },
        playStart('golf-orbit', pageView),
        playTime('golf-orbit', pageView, 1, 60_000),
        playStart('master-chess'),
      ]);
      const swipeNumbers = async () =>
        (
          await prisma.gameStatsDaily.findMany({
            select: {
              game: { select: { slug: true } },
              swipePlays: true,
              swipeMinutes: true,
              updatedAt: true,
            },
            orderBy: { game: { slug: 'asc' } },
          })
        ).map(({ game, swipePlays, swipeMinutes, updatedAt }) => ({
          slug: game.slug,
          swipePlays: Number(swipePlays),
          swipeMinutes: Number(swipeMinutes),
          updatedAt,
        }));

      await rollUpStats(prisma, now);
      const first = await swipeNumbers();
      await rollUpStats(prisma, now);

      expect(await summary()).toEqual([
        { slug: 'golf-orbit', date: '2026-03-01', plays: 2, minutes: 3 },
        { slug: 'master-chess', date: '2026-03-01', plays: 1, minutes: 0 },
      ]);
      expect(
        first.map(({ slug, swipePlays, swipeMinutes }) => ({ slug, swipePlays, swipeMinutes })),
      ).toEqual([
        { slug: 'golf-orbit', swipePlays: 1, swipeMinutes: 2 },
        { slug: 'master-chess', swipePlays: 0, swipeMinutes: 0 },
      ]);
      expect(await swipeNumbers()).toEqual(first);
    });

    it('also fixes yesterday during the first 10 minutes after midnight UTC', async () => {
      await insertEvents('2026-02-28T23:58:00.000Z', [playStart('golf-orbit')]);
      await insertEvents('2026-03-01T00:01:00.000Z', [playStart('master-chess')]);
      await rollUpStats(prisma, new Date('2026-02-28T23:59:00.000Z'));
      await insertEvents('2026-02-28T23:59:30.000Z', [playStart('golf-orbit')]);

      await rollUpStats(prisma, new Date('2026-03-01T00:05:00.000Z'));

      expect(await summary()).toEqual([
        { slug: 'golf-orbit', date: '2026-02-28', plays: 2, minutes: 0 },
        { slug: 'master-chess', date: '2026-03-01', plays: 1, minutes: 0 },
      ]);
    });

    it('counts events that reach the worker after their day ended, per Game and for the site', async () => {
      const lateDay = new Date(Date.now() - 3 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
      const sitePlays = async () =>
        (await prisma.siteStatsDaily.findUnique({ where: { date: new Date(lateDay) } }))?.plays;

      await insertEvents(`${lateDay}T23:58:00.000Z`, [playStart('golf-orbit')]);
      await run('stats-rollup', { version: 1 });

      expect(await summary()).toEqual([
        { slug: 'golf-orbit', date: lateDay, plays: 1, minutes: 0 },
      ]);
      expect(await sitePlays()).toBe(1n);

      await insertEvents(`${lateDay}T23:59:00.000Z`, [playStart('golf-orbit')]);
      await run('stats-rollup', { version: 1 });

      expect(await summary()).toEqual([
        { slug: 'golf-orbit', date: lateDay, plays: 2, minutes: 0 },
      ]);
      expect(await sitePlays()).toBe(2n);
    });

    describe('settling past days', () => {
      let marks: Redis;

      beforeAll(() => {
        marks = new Redis(redis.getConnectionUrl(), { db: 1 });
      });

      beforeEach(async () => {
        await marks.flushdb();
      });

      afterAll(() => {
        marks.disconnect();
      });

      it('settles a day whose last events were never rolled up because the job was down over midnight', async () => {
        await settlePastDays(prisma, marks, new Date('2026-03-01T23:50:00.000Z'));
        await insertPlayEvents(prisma, {
          version: 1,
          receivedAt: '2026-03-01T23:55:00.000Z',
          events: [playStart('golf-orbit')],
        });

        await settlePastDays(prisma, marks, new Date('2026-03-02T06:00:00.000Z'));

        expect(await summary()).toEqual([
          { slug: 'golf-orbit', date: '2026-03-01', plays: 1, minutes: 0 },
        ]);
      });

      it('never recounts a day whose raw events the 30-day retention may have deleted', async () => {
        const lateAt = new Date('2026-03-01T23:55:00.000Z');
        const event = playStart('golf-orbit');
        await insertPlayEvents(prisma, {
          version: 1,
          receivedAt: lateAt.toISOString(),
          events: [event, playStart('golf-orbit')],
        });
        await rollUpStats(prisma, lateAt);
        await prisma.playEvent.deleteMany({ where: { viewId: event.viewId } });
        const now = new Date('2026-03-31T00:30:00.000Z');
        await markLateDay(marks, lateAt, now);

        await settlePastDays(prisma, marks, now);

        expect(await summary()).toEqual([
          { slug: 'golf-orbit', date: '2026-03-01', plays: 2, minutes: 0 },
        ]);
      });
    });
  });

  describe('the play-events-retention job', () => {
    const dayMs = 24 * 60 * 60 * 1000;
    const daysAgo = (now: Date, days: number, extraMs = 0) =>
      new Date(now.getTime() - days * dayMs - extraMs).toISOString();

    it('deletes raw events older than 30 days, keeps newer ones and every daily stats row', async () => {
      const now = new Date();
      await insertEvents(daysAgo(now, 45), [playStart('golf-orbit')]);
      await insertEvents(daysAgo(now, 30, 60_000), [playStart('golf-orbit')]);
      await insertEvents(daysAgo(now, 30, -60_000), [playStart('master-chess')]);
      await insertEvents(daysAgo(now, 1), [playStart('master-chess')]);
      await rollUpStats(prisma, new Date(daysAgo(now, 45)));
      await rollUpStats(prisma, new Date(daysAgo(now, 1)));
      const statsBefore = await statsRows();

      await run('play-events-retention', { version: 1 });

      expect((await storedEvents()).map(({ ts }) => ts.toISOString()).sort()).toEqual([
        daysAgo(now, 30, -60_000),
        daysAgo(now, 1),
      ]);
      expect(statsBefore).toHaveLength(2);
      expect(await statsRows()).toEqual(statsBefore);
    });

    it('deletes in batches until no old event is left, and a second run changes nothing', async () => {
      const now = new Date('2026-03-01T03:00:00.000Z');
      await insertEvents('2026-01-15T12:00:00.000Z', [
        playStart('golf-orbit'),
        playStart('golf-orbit'),
        playStart('master-chess'),
        playStart('master-chess'),
        playStart('master-chess'),
      ]);
      await insertEvents('2026-02-27T12:00:00.000Z', [playStart('golf-orbit')]);

      await deleteOldPlayEvents(prisma, now, 2);
      const kept = await storedEvents();
      await deleteOldPlayEvents(prisma, now, 2);

      expect(kept.map(({ ts }) => ts.toISOString())).toEqual(['2026-02-27T12:00:00.000Z']);
      expect(await storedEvents()).toEqual(kept);
    });
  });
});
