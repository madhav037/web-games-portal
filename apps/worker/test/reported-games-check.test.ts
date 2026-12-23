import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { INestApplicationContext } from '@nestjs/common';
import { PostgreSqlContainer, type StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import { RedisContainer, type StartedRedisContainer } from '@testcontainers/redis';
import { applyMigrations, createPrismaClient, type PrismaClient } from '@wgp/db';
import { BullMqJobQueue } from '@wgp/jobs';
import { Job, Queue, QueueEvents } from 'bullmq';
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  type MockInstance,
  vi,
} from 'vitest';
import { loadEnv } from '../src/common/env.js';
import { checkReportedGames } from '../src/health-check/check-reported-games.js';
import { createWorker } from '../src/worker.js';

type Reason = 'notLoading' | 'stuck' | 'notFamilySafe' | 'other';

const minutesAgo = (minutes: number) => new Date(Date.now() - minutes * 60_000);

describe('reported-games-check job', () => {
  let postgres: StartedPostgreSqlContainer;
  let redis: StartedRedisContainer;
  let worker: INestApplicationContext;
  let jobQueue: BullMqJobQueue;
  let prisma: PrismaClient;
  let checkQueue: Queue;
  let checkEvents: QueueEvents;
  let cachePurgeQueue: Queue;
  let gameOrigin: string;
  let answers: Map<string, number[]>;
  let probes: string[];
  let waits: number[];
  let stdout: MockInstance<typeof process.stdout.write>;
  let stderr: MockInstance<typeof process.stderr.write>;

  const gamePages = createServer((request, response) => {
    const { pathname } = new URL(request.url ?? '', 'http://x');
    probes.push(pathname.slice('/export/game/'.length));
    const queue = answers.get(pathname) ?? [200];
    const answer = queue.length > 1 ? queue.shift() : queue[0];
    response.writeHead(answer ?? 200, { 'content-type': 'text/html' }).end('<!doctype html>');
  });

  beforeAll(async () => {
    [postgres, redis] = await Promise.all([
      new PostgreSqlContainer('postgres:18-alpine').start(),
      new RedisContainer('redis:8-alpine').start(),
      new Promise<void>((resolve) => gamePages.listen(0, '127.0.0.1', resolve)),
    ]);
    const databaseUrl = postgres.getConnectionUri();
    const connection = { url: redis.getConnectionUrl() };
    gameOrigin = `http://127.0.0.1:${(gamePages.address() as AddressInfo).port}`;
    applyMigrations(databaseUrl);
    worker = await createWorker(
      loadEnv({
        DATABASE_URL: databaseUrl,
        REDIS_URL: connection.url,
        PLAYGAMA_GAME_ORIGIN: gameOrigin,
      }),
      { Playgama: async () => [] },
    );
    jobQueue = new BullMqJobQueue(connection.url, () => undefined);
    prisma = createPrismaClient(databaseUrl);
    checkQueue = new Queue('reported-games-check', { connection });
    checkEvents = new QueueEvents('reported-games-check', { connection });
    cachePurgeQueue = new Queue('cache-purge', { connection });
    await checkEvents.waitUntilReady();
  });

  afterAll(async () => {
    await worker?.close();
    await jobQueue?.close();
    await checkQueue?.close();
    await checkEvents?.close();
    await cachePurgeQueue?.close();
    await prisma?.$disconnect();
    await new Promise<void>((resolve) => gamePages.close(() => resolve()));
    await Promise.all([postgres?.stop(), redis?.stop()]);
  });

  beforeEach(async () => {
    await prisma.$executeRaw`TRUNCATE chat_reports, chat_messages, room_members, rooms, admin_actions, favorites, play_history, ratings, play_events, game_stats_daily, reports, challenges, game_categories, game_tags, categories, tags, game_health_checks, health_check_runs, feed_sync_runs, games, feeds`;
    await cachePurgeQueue.obliterate({ force: true });
    answers = new Map();
    probes = [];
    waits = [];
    stdout = vi.spyOn(process.stdout, 'write');
    stderr = vi.spyOn(process.stderr, 'write');
  });

  afterEach(() => {
    stdout.mockRestore();
    stderr.mockRestore();
  });

  async function addGames(
    games: { slug: string; status?: 'active' | 'hidden' | 'broken'; feed?: string }[],
  ): Promise<void> {
    for (const { slug, status = 'active', feed: feedName = 'Playgama' } of games) {
      const feed = await prisma.feed.upsert({
        where: { name: feedName },
        create: { name: feedName },
        update: {},
      });
      await prisma.game.create({
        data: {
          feedId: feed.id,
          feedGameId: slug,
          slug,
          title: slug,
          embedUrl: `https://playgama.com/export/game/${slug}?clid=test-clid`,
          thumbnailUrl: `https://static.playgama.com/${slug}.png`,
          status,
          hiddenReason: status === 'hidden' ? 'notFamilySafe' : null,
          publishedAt: new Date(),
        },
      });
    }
  }

  async function report(slug: string, reason: Reason, createdAt = new Date()): Promise<void> {
    const game = await prisma.game.findUniqueOrThrow({ where: { slug } });
    await prisma.report.create({
      data: { targetType: 'game', gameId: game.id, reason, createdAt },
    });
  }

  async function checkedAt(slug: string, at: Date): Promise<void> {
    const game = await prisma.game.findUniqueOrThrow({ where: { slug } });
    await prisma.gameHealthCheck.create({
      data: { gameId: game.id, checkedAt: at, passed: true, failedProbes: 0, lastStatus: 200 },
    });
  }

  const check = () =>
    checkReportedGames(prisma, gameOrigin, async (ms) => {
      waits.push(ms);
    });

  async function runJob(): Promise<void> {
    const jobId = await jobQueue.add('reported-games-check', { version: 1 });
    const job = await Job.fromId(checkQueue, jobId);
    await job?.waitUntilFinished(checkEvents, 60_000);
  }

  async function statuses(): Promise<Record<string, string>> {
    const games = await prisma.game.findMany({ orderBy: { slug: 'asc' } });
    return Object.fromEntries(games.map(({ slug, status }) => [slug, status]));
  }

  async function cachePurgePayloads(): Promise<unknown[]> {
    const jobs = await cachePurgeQueue.getJobs(['waiting', 'active', 'completed', 'failed']);
    return jobs.map((job): unknown => job.data);
  }

  function healthCheckLogs(): unknown[] {
    return [...stdout.mock.calls, ...stderr.mock.calls]
      .flatMap(([chunk]) => String(chunk).split('\n'))
      .filter((line) => line.includes('"context":"HealthCheck"'))
      .map((line): unknown => JSON.parse(line));
  }

  it('schedules itself every 15 minutes with retries', async () => {
    expect(await checkQueue.getJobSchedulers()).toEqual([
      expect.objectContaining({
        pattern: '*/15 * * * *',
        tz: 'UTC',
        template: {
          data: { version: 1 },
          opts: expect.objectContaining({
            attempts: 3,
            backoff: { type: 'exponential', delay: 1_000 },
          }),
        },
      }),
    ]);
  });

  it(
    'marks a reported Game whose page fails twice, 30 seconds apart, broken and purges its page',
    { timeout: 90_000 },
    async () => {
      await addGames([{ slug: 'dead' }, { slug: 'fine' }]);
      answers.set('/export/game/dead', [404]);
      await report('dead', 'notLoading');
      const started = Date.now();

      await runJob();

      expect(Date.now() - started).toBeGreaterThanOrEqual(30_000);
      expect(await statuses()).toEqual({ dead: 'broken', fine: 'active' });
      expect(probes).toEqual(['dead', 'dead']);
      expect(
        await prisma.gameHealthCheck.findFirstOrThrow({ where: { game: { slug: 'dead' } } }),
      ).toMatchObject({
        passed: false,
        failedProbes: 2,
        lastStatus: 404,
        brokenAt: expect.any(Date),
      });
      expect(await prisma.report.findFirstOrThrow()).toMatchObject({ status: 'open' });
      expect(await cachePurgePayloads()).toEqual([{ version: 1, gameSlugs: ['dead'] }]);
      expect(await prisma.healthCheckRun.count()).toBe(0);
      expect(healthCheckLogs()).toEqual([
        expect.objectContaining({
          message: 'Reported Game marked broken',
          game: 'dead',
          failedProbes: 2,
          lastStatus: 404,
          lastError: null,
        }),
      ]);
    },
  );

  it(
    'still purges a reported Game a run marked broken when that run throws after marking it and its retry finishes',
    { timeout: 150_000 },
    async () => {
      await addGames([{ slug: 'dead' }, { slug: 'fine' }]);
      answers.set('/export/game/dead', [404]);
      await report('dead', 'notLoading');
      await prisma.$executeRawUnsafe('CREATE SEQUENCE health_record_writes');
      await prisma.$executeRawUnsafe(
        `CREATE FUNCTION refuse_first_health_record() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF nextval('health_record_writes') = 1 THEN RAISE EXCEPTION 'health record write refused'; END IF; RETURN NEW; END $$`,
      );
      await prisma.$executeRawUnsafe(
        'CREATE TRIGGER refuse_first_health_record BEFORE INSERT OR UPDATE ON game_health_checks FOR EACH ROW EXECUTE FUNCTION refuse_first_health_record()',
      );
      try {
        const jobId = await jobQueue.add('reported-games-check', { version: 1 });
        await vi.waitFor(
          async () => expect(await checkQueue.getJobState(jobId)).toBe('completed'),
          { timeout: 120_000, interval: 250 },
        );
      } finally {
        await prisma.$executeRawUnsafe(
          'DROP TRIGGER refuse_first_health_record ON game_health_checks',
        );
        await prisma.$executeRawUnsafe('DROP FUNCTION refuse_first_health_record');
        await prisma.$executeRawUnsafe('DROP SEQUENCE health_record_writes');
      }

      expect(await statuses()).toEqual({ dead: 'broken', fine: 'active' });
      expect(await cachePurgePayloads()).toEqual([{ version: 1, gameSlugs: ['dead'] }]);
    },
  );

  it('keeps a reported Game whose page passes active, its report open, and purges nothing', async () => {
    await addGames([{ slug: 'fine' }]);
    await report('fine', 'stuck');

    await runJob();

    expect(await statuses()).toEqual({ fine: 'active' });
    expect(probes).toEqual(['fine']);
    expect(
      await prisma.gameHealthCheck.findFirstOrThrow({ where: { game: { slug: 'fine' } } }),
    ).toMatchObject({ passed: true, failedProbes: 0, lastStatus: 200, brokenAt: null });
    expect(await prisma.report.findFirstOrThrow()).toMatchObject({ status: 'open' });
    expect(await cachePurgePayloads()).toEqual([]);
    expect(healthCheckLogs()).toEqual([]);
  });

  it('keeps a Game active when the second probe 30 seconds later passes', async () => {
    await addGames([{ slug: 'blip' }]);
    answers.set('/export/game/blip', [503, 200]);
    await report('blip', 'notLoading');

    expect(await check()).toEqual([]);

    expect(waits).toEqual([30_000]);
    expect(probes).toEqual(['blip', 'blip']);
    expect(await statuses()).toEqual({ blip: 'active' });
    expect(
      await prisma.gameHealthCheck.findFirstOrThrow({ where: { game: { slug: 'blip' } } }),
    ).toMatchObject({ passed: true, failedProbes: 1, lastStatus: 200 });
  });

  it('checks a Game once however many reports it has, and only for not-loading and stuck reports', async () => {
    await addGames([
      { slug: 'many' },
      { slug: 'unsafe' },
      { slug: 'other' },
      { slug: 'stuck' },
      { slug: 'unreported' },
    ]);
    for (const slug of ['many', 'unsafe', 'other', 'stuck', 'unreported']) {
      answers.set(`/export/game/${slug}`, [404]);
    }
    await report('many', 'notLoading');
    await report('many', 'notLoading');
    await report('many', 'stuck');
    await report('unsafe', 'notFamilySafe');
    await report('other', 'other');
    await report('stuck', 'stuck');

    expect(await check()).toEqual(['many', 'stuck']);

    expect([...probes].sort()).toEqual(['many', 'many', 'stuck', 'stuck']);
    expect(await statuses()).toEqual({
      many: 'broken',
      other: 'active',
      stuck: 'broken',
      unreported: 'active',
      unsafe: 'active',
    });
  });

  it('skips a Game checked in the last 15 minutes and one whose report is older than its last check', async () => {
    await addGames([{ slug: 'recent' }, { slug: 'old-report' }, { slug: 'due' }]);
    await checkedAt('recent', minutesAgo(10));
    await report('recent', 'notLoading', minutesAgo(5));
    await checkedAt('old-report', minutesAgo(30));
    await report('old-report', 'notLoading', minutesAgo(40));
    await checkedAt('due', minutesAgo(20));
    await report('due', 'notLoading', minutesAgo(5));

    await check();

    expect(probes).toEqual(['due']);
  });

  it('checks only active Games of the Playgama Feed', async () => {
    await addGames([
      { slug: 'hidden', status: 'hidden' },
      { slug: 'broken', status: 'broken' },
      { slug: 'other-feed', feed: 'GameDistribution' },
    ]);
    for (const slug of ['hidden', 'broken', 'other-feed']) {
      await report(slug, 'notLoading');
    }

    expect(await check()).toEqual([]);

    expect(probes).toEqual([]);
    expect(await prisma.gameHealthCheck.count()).toBe(0);
  });

  it('is safe to run twice', async () => {
    await addGames([{ slug: 'dead' }, { slug: 'fine' }]);
    answers.set('/export/game/dead', [404]);
    await report('dead', 'notLoading');
    await report('fine', 'stuck');

    expect(await check()).toEqual(['dead']);
    const afterFirst = await statuses();
    expect(await check()).toEqual([]);

    expect(await statuses()).toEqual(afterFirst);
    expect([...probes].sort()).toEqual(['dead', 'dead', 'fine']);
  });

  it('checks at most 20 Games per run, oldest report first', async () => {
    const slugs = Array.from(
      { length: 22 },
      (_, index) => `game-${String(index).padStart(2, '0')}`,
    );
    await addGames(slugs.map((slug) => ({ slug })));
    for (const [index, slug] of slugs.entries()) {
      await report(slug, 'notLoading', minutesAgo(index + 1));
    }
    await report('game-00', 'stuck', minutesAgo(100));

    await check();

    expect([...probes].sort()).toEqual(['game-00', ...slugs.slice(3)].sort());
  });
});
