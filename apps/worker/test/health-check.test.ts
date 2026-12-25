import { createServer, type IncomingHttpHeaders } from 'node:http';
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
import { createWorker } from '../src/worker.js';

type Answer = number | 'reset';

describe('health-check job', () => {
  let postgres: StartedPostgreSqlContainer;
  let redis: StartedRedisContainer;
  let worker: INestApplicationContext;
  let jobQueue: BullMqJobQueue;
  let prisma: PrismaClient;
  let healthCheckQueue: Queue;
  let healthCheckEvents: QueueEvents;
  let cachePurgeQueue: Queue;
  let answers: Map<string, Answer[]>;
  let probes: { path: string; headers: IncomingHttpHeaders }[];
  let stderr: MockInstance<typeof process.stderr.write>;
  let stdout: MockInstance<typeof process.stdout.write>;

  const gamePages = createServer((request, response) => {
    const url = request.url ?? '';
    probes.push({ path: url, headers: request.headers });
    const queue = answers.get(new URL(url, 'http://x').pathname) ?? [200];
    const answer = queue.length > 1 ? queue.shift() : queue[0];
    if (answer === 'reset') {
      request.socket.destroy();
      return;
    }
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
    applyMigrations(databaseUrl);
    worker = await createWorker(
      loadEnv({
        DATABASE_URL: databaseUrl,
        REDIS_URL: connection.url,
        PLAYGAMA_GAME_ORIGIN: `http://127.0.0.1:${(gamePages.address() as AddressInfo).port}`,
        GAMEPIX_GAME_ORIGIN: `http://127.0.0.1:${(gamePages.address() as AddressInfo).port}`,
      }),
      { Playgama: async () => [] },
    );
    jobQueue = new BullMqJobQueue(connection.url, () => undefined);
    prisma = createPrismaClient(databaseUrl);
    healthCheckQueue = new Queue('health-check', { connection });
    healthCheckEvents = new QueueEvents('health-check', { connection });
    cachePurgeQueue = new Queue('cache-purge', { connection });
    await healthCheckEvents.waitUntilReady();
  });

  afterAll(async () => {
    await worker?.close();
    await jobQueue?.close();
    await healthCheckQueue?.close();
    await healthCheckEvents?.close();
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
    stderr = vi.spyOn(process.stderr, 'write');
    stdout = vi.spyOn(process.stdout, 'write');
  });

  afterEach(() => {
    stderr.mockRestore();
    stdout.mockRestore();
  });

  async function addGames(
    feedName: string,
    games: { slug: string; status?: 'active' | 'hidden' | 'broken' }[],
  ): Promise<void> {
    const feed = await prisma.feed.upsert({
      where: { name: feedName },
      create: { name: feedName },
      update: {},
    });
    await prisma.game.createMany({
      data: games.map(({ slug, status = 'active' }) => ({
        feedId: feed.id,
        feedGameId: slug,
        slug,
        title: slug,
        embedUrl:
          feedName === 'GamePix'
            ? `https://play.gamepix.com/${slug}/embed?sid=test-sid`
            : `https://playgama.com/export/game/${slug}?clid=test-clid`,
        thumbnailUrl: `https://static.playgama.com/${slug}.png`,
        status,
        hiddenReason: status === 'hidden' ? 'notFamilySafe' : null,
        publishedAt: new Date(),
      })),
    });
  }

  const healthy = (count: number) =>
    Array.from({ length: count }, (_, index) => ({ slug: `healthy-${index + 1}` }));

  async function runHealthCheck(feedName = 'Playgama'): Promise<void> {
    const jobId = await jobQueue.add('health-check', { version: 1, feedName });
    const job = await Job.fromId(healthCheckQueue, jobId);
    await job?.waitUntilFinished(healthCheckEvents, 20_000);
  }

  async function statuses(): Promise<Record<string, string>> {
    const games = await prisma.game.findMany({ orderBy: { slug: 'asc' } });
    return Object.fromEntries(games.map(({ slug, status }) => [slug, status]));
  }

  async function cachePurgePayloads(): Promise<unknown[]> {
    const jobs = await cachePurgeQueue.getJobs([
      'waiting',
      'active',
      'completed',
      'failed',
      'delayed',
    ]);
    return jobs.sort((a, b) => a.timestamp - b.timestamp).map((job): unknown => job.data);
  }

  function healthCheckLogs(): unknown[] {
    return [...stdout.mock.calls, ...stderr.mock.calls]
      .flatMap(([chunk]) => String(chunk).split('\n'))
      .filter((line) => line.includes('"context":"HealthCheck"'))
      .map((line): unknown => JSON.parse(line));
  }

  it('marks a Game failing both probes broken, keeps one failing once active and records the run', async () => {
    await addGames('Playgama', [
      { slug: 'dead' },
      { slug: 'flaky' },
      { slug: 'fine' },
      ...healthy(2),
    ]);
    answers.set('/export/game/dead', [404]);
    answers.set('/export/game/flaky', [503, 200]);

    await runHealthCheck();

    expect(await statuses()).toEqual({
      dead: 'broken',
      flaky: 'active',
      fine: 'active',
      'healthy-1': 'active',
      'healthy-2': 'active',
    });
    const checks = await prisma.gameHealthCheck.findMany({
      include: { game: { select: { slug: true } } },
    });
    const bySlug = Object.fromEntries(checks.map((check) => [check.game.slug, check]));
    expect(bySlug.dead).toMatchObject({
      passed: false,
      failedProbes: 2,
      lastStatus: 404,
      lastError: null,
      brokenAt: expect.any(Date),
    });
    expect(bySlug.flaky).toMatchObject({
      passed: true,
      failedProbes: 1,
      lastStatus: 200,
      brokenAt: null,
    });
    expect(bySlug.fine).toMatchObject({
      passed: true,
      failedProbes: 0,
      lastStatus: 200,
      brokenAt: null,
    });
    expect(await prisma.healthCheckRun.findMany()).toEqual([
      expect.objectContaining({
        status: 'ok',
        checked: 5,
        failed: 1,
        newlyBroken: 1,
        recovered: 0,
        cause: null,
        startedAt: expect.any(Date),
        finishedAt: expect.any(Date),
      }),
    ]);
    expect(healthCheckLogs()).toEqual([
      expect.objectContaining({
        message: 'Health check run finished',
        feed: 'Playgama',
        status: 'ok',
        checked: 5,
        failed: 1,
        newlyBroken: 1,
        recovered: 0,
      }),
    ]);
  });

  it('probes the embed URL on the configured origin with a plain user agent, and probes failures again at the end', async () => {
    await addGames('Playgama', [{ slug: 'a-dead' }, { slug: 'b-fine' }]);
    answers.set('/export/game/a-dead', [404]);

    await runHealthCheck();

    const paths = probes.map(({ path }) => path);
    expect(paths.slice(0, 2).sort()).toEqual([
      '/export/game/a-dead?clid=test-clid',
      '/export/game/b-fine?clid=test-clid',
    ]);
    expect(paths.slice(2)).toEqual(['/export/game/a-dead?clid=test-clid']);
    expect(probes[0]?.headers['user-agent']).toBe('Mozilla/5.0 (compatible; GameHealthCheck/1.0)');
    expect(probes[0]?.headers.cookie).toBeUndefined();
  });

  it('records the error name when a Game page gives no answer', async () => {
    await addGames('Playgama', [{ slug: 'gone' }, ...healthy(4)]);
    answers.set('/export/game/gone', ['reset']);

    await runHealthCheck();

    expect((await statuses()).gone).toBe('broken');
    expect(
      await prisma.gameHealthCheck.findFirstOrThrow({ where: { game: { slug: 'gone' } } }),
    ).toMatchObject({
      passed: false,
      failedProbes: 2,
      lastStatus: null,
      lastError: expect.stringMatching(/^[A-Za-z_]+$/),
    });
  });

  it('probes active and broken Games but never Hidden Games or the Games of other Feeds', async () => {
    await addGames('Playgama', [
      { slug: 'hidden', status: 'hidden' },
      { slug: 'already-broken', status: 'broken' },
      { slug: 'fine' },
    ]);
    await addGames('GameDistribution', [{ slug: 'other-feed' }]);
    for (const slug of ['hidden', 'already-broken', 'other-feed']) {
      answers.set(`/export/game/${slug}`, [404]);
    }

    await runHealthCheck();
    await runHealthCheck('GameDistribution');

    expect([...new Set(probes.map(({ path }) => path))].sort()).toEqual([
      '/export/game/already-broken?clid=test-clid',
      '/export/game/fine?clid=test-clid',
    ]);
    expect(await statuses()).toEqual({
      'already-broken': 'broken',
      fine: 'active',
      hidden: 'hidden',
      'other-feed': 'active',
    });
    expect(
      (await prisma.gameHealthCheck.findMany({ include: { game: true } })).map(
        ({ game }) => game.slug,
      ),
    ).toEqual(expect.arrayContaining(['already-broken', 'fine']));
    expect(await prisma.gameHealthCheck.count()).toBe(2);
    expect(await prisma.healthCheckRun.count()).toBe(1);
  });

  it('leaves a returned broken Game alone until an admin asks for its check, then brings it back', async () => {
    await addGames('Playgama', [{ slug: 'returned', status: 'broken' }, { slug: 'fine' }]);
    const setHeld = (hiddenWhileBroken: boolean) =>
      prisma.game.updateMany({ where: { slug: 'returned' }, data: { hiddenWhileBroken } });
    await setHeld(true);

    await runHealthCheck();
    expect(probes.map(({ path }) => path)).toEqual(['/export/game/fine?clid=test-clid']);
    expect(await statuses()).toEqual({ fine: 'active', returned: 'broken' });

    await setHeld(false);
    await runHealthCheck();
    expect(await statuses()).toEqual({ fine: 'active', returned: 'active' });
  });

  it('queues one cache-purge with the changed slugs, none when nothing changed, and gives the same statuses when run twice', async () => {
    await addGames('Playgama', [{ slug: 'dead-1' }, { slug: 'dead-2' }, ...healthy(8)]);
    answers.set('/export/game/dead-1', [404]);
    answers.set('/export/game/dead-2', [500]);

    await runHealthCheck();
    const afterFirst = await statuses();
    await runHealthCheck();

    expect(afterFirst).toMatchObject({
      'dead-1': 'broken',
      'dead-2': 'broken',
      'healthy-8': 'active',
    });
    expect(await statuses()).toEqual(afterFirst);
    expect(await cachePurgePayloads()).toEqual([{ version: 1, gameSlugs: ['dead-1', 'dead-2'] }]);
    expect(await prisma.healthCheckRun.findMany({ orderBy: { startedAt: 'asc' } })).toEqual([
      expect.objectContaining({ status: 'ok', checked: 10, failed: 2, newlyBroken: 2 }),
      expect.objectContaining({ status: 'ok', checked: 10, failed: 2, newlyBroken: 0 }),
    ]);
  });

  it('still purges the Games a run marked broken when that run throws after marking them and its retry finishes', async () => {
    await addGames('Playgama', [{ slug: 'dead-1' }, ...healthy(9)]);
    answers.set('/export/game/dead-1', [404]);
    await prisma.$executeRawUnsafe('CREATE SEQUENCE health_record_writes');
    await prisma.$executeRawUnsafe(
      `CREATE FUNCTION refuse_first_health_record() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF nextval('health_record_writes') = 1 THEN RAISE EXCEPTION 'health record write refused'; END IF; RETURN NEW; END $$`,
    );
    await prisma.$executeRawUnsafe(
      'CREATE TRIGGER refuse_first_health_record BEFORE INSERT OR UPDATE ON game_health_checks FOR EACH ROW EXECUTE FUNCTION refuse_first_health_record()',
    );
    try {
      const jobId = await jobQueue.add('health-check', { version: 1, feedName: 'Playgama' });
      await vi.waitFor(
        async () => expect(await healthCheckQueue.getJobState(jobId)).toBe('completed'),
        { timeout: 20_000, interval: 100 },
      );
    } finally {
      await prisma.$executeRawUnsafe(
        'DROP TRIGGER refuse_first_health_record ON game_health_checks',
      );
      await prisma.$executeRawUnsafe('DROP FUNCTION refuse_first_health_record');
      await prisma.$executeRawUnsafe('DROP SEQUENCE health_record_writes');
    }

    expect(await statuses()).toMatchObject({ 'dead-1': 'broken' });
    expect(await cachePurgePayloads()).toEqual([{ version: 1, gameSlugs: ['dead-1'] }]);
    expect(await prisma.feed.findFirstOrThrow()).toMatchObject({
      healthCheckUnpurgedGameSlugs: [],
    });
  }, 30_000);

  it('queues no cache-purge when every Game passes', async () => {
    await addGames('Playgama', [{ slug: 'fine' }]);

    await runHealthCheck();

    expect(await cachePurgePayloads()).toEqual([]);
    expect(await statuses()).toEqual({ fine: 'active' });
  });

  it('brings back a broken Game when a probe passes, counts it as recovered and purges its page', async () => {
    await addGames('Playgama', [
      { slug: 'back', status: 'broken' },
      { slug: 'blip', status: 'broken' },
      { slug: 'still-dead', status: 'broken' },
      ...healthy(7),
    ]);
    answers.set('/export/game/blip', [503, 200]);
    answers.set('/export/game/still-dead', [404]);

    await runHealthCheck();

    expect(await statuses()).toMatchObject({
      back: 'active',
      blip: 'active',
      'still-dead': 'broken',
    });
    expect(await cachePurgePayloads()).toEqual([{ version: 1, gameSlugs: ['back', 'blip'] }]);
    expect(await prisma.healthCheckRun.findMany()).toEqual([
      expect.objectContaining({
        status: 'ok',
        checked: 10,
        failed: 1,
        newlyBroken: 0,
        recovered: 2,
        cause: null,
      }),
    ]);
    expect(healthCheckLogs()).toEqual([
      expect.objectContaining({
        status: 'ok',
        recovered: 2,
        newlyBroken: 0,
      }),
    ]);
  });

  it('marks Games broken when exactly 20% of the probed Games fail both probes', async () => {
    await addGames('Playgama', [{ slug: 'dead-1' }, { slug: 'dead-2' }, ...healthy(8)]);
    answers.set('/export/game/dead-1', [404]);
    answers.set('/export/game/dead-2', [404]);

    await runHealthCheck();

    expect(await statuses()).toMatchObject({ 'dead-1': 'broken', 'dead-2': 'broken' });
    expect(await prisma.healthCheckRun.findFirstOrThrow()).toMatchObject({
      status: 'ok',
      failed: 2,
      newlyBroken: 2,
    });
  });

  it('marks nothing broken but still recovers Games when more than 20% fail, and records a safety stop', async () => {
    await addGames('Playgama', [
      { slug: 'dead-1' },
      { slug: 'dead-2' },
      { slug: 'dead-3' },
      { slug: 'back', status: 'broken' },
      ...healthy(6),
    ]);
    for (const slug of ['dead-1', 'dead-2', 'dead-3']) {
      answers.set(`/export/game/${slug}`, [404]);
    }

    await runHealthCheck();

    expect(await statuses()).toMatchObject({
      'dead-1': 'active',
      'dead-2': 'active',
      'dead-3': 'active',
      back: 'active',
    });
    expect(
      await prisma.gameHealthCheck.findFirstOrThrow({ where: { game: { slug: 'dead-1' } } }),
    ).toMatchObject({ passed: false, failedProbes: 2, lastStatus: 404, brokenAt: null });
    expect(await cachePurgePayloads()).toEqual([{ version: 1, gameSlugs: ['back'] }]);
    expect(await prisma.healthCheckRun.findMany()).toEqual([
      expect.objectContaining({
        status: 'failed',
        cause: 'safety-stop',
        checked: 10,
        failed: 3,
        newlyBroken: 0,
        recovered: 1,
      }),
    ]);
    expect(healthCheckLogs()).toEqual([
      expect.objectContaining({
        level: 'error',
        message: 'Health check run failed',
        feed: 'Playgama',
        status: 'failed',
        cause: 'safety-stop',
        checked: 10,
        failed: 3,
        newlyBroken: 0,
        recovered: 1,
      }),
    ]);
  });

  describe('GamePix Feed', () => {
    it('marks a GamePix Game whose page answers 404 on both probes broken and recovers it when it passes again', async () => {
      await addGames('GamePix', [{ slug: 'dead' }, ...healthy(4)]);
      answers.set('/dead/embed', [404]);

      await runHealthCheck('GamePix');

      expect(await statuses()).toMatchObject({ dead: 'broken', 'healthy-1': 'active' });
      expect(probes.map(({ path }) => path)).toContain('/dead/embed?sid=test-sid');

      answers.set('/dead/embed', [200]);
      await runHealthCheck('GamePix');

      expect((await statuses()).dead).toBe('active');
      expect(await cachePurgePayloads()).toEqual([
        { version: 1, gameSlugs: ['dead'] },
        { version: 1, gameSlugs: ['dead'] },
      ]);
      const feed = await prisma.feed.findUniqueOrThrow({ where: { name: 'GamePix' } });
      expect(
        await prisma.healthCheckRun.findMany({
          where: { feedId: feed.id },
          orderBy: { startedAt: 'asc' },
        }),
      ).toEqual([
        expect.objectContaining({ status: 'ok', checked: 5, failed: 1, newlyBroken: 1 }),
        expect.objectContaining({ status: 'ok', checked: 5, failed: 0, recovered: 1 }),
      ]);
    });

    it("trips the GamePix safety stop when every GamePix page fails, leaving Playgama's statuses and runs untouched", async () => {
      await addGames('Playgama', [
        { slug: 'playgama-fine' },
        { slug: 'playgama-broken', status: 'broken' },
        ...healthy(3),
      ]);
      answers.set('/export/game/playgama-broken', [404]);
      await runHealthCheck('Playgama');
      const playgamaRuns = await prisma.healthCheckRun.findMany({
        where: { feed: { name: 'Playgama' } },
      });
      const playgamaStatuses = await statuses();
      await addGames('GamePix', [
        { slug: 'gamepix-1' },
        { slug: 'gamepix-2' },
        { slug: 'gamepix-3' },
      ]);
      for (const slug of ['gamepix-1', 'gamepix-2', 'gamepix-3']) {
        answers.set(`/${slug}/embed`, [404]);
      }

      await runHealthCheck('GamePix');

      expect(await statuses()).toEqual({
        ...playgamaStatuses,
        'gamepix-1': 'active',
        'gamepix-2': 'active',
        'gamepix-3': 'active',
      });
      expect(
        await prisma.healthCheckRun.findMany({ where: { feed: { name: 'Playgama' } } }),
      ).toEqual(playgamaRuns);
      expect(
        await prisma.healthCheckRun.findMany({ where: { feed: { name: 'GamePix' } } }),
      ).toEqual([
        expect.objectContaining({
          status: 'failed',
          cause: 'safety-stop',
          checked: 3,
          failed: 3,
          newlyBroken: 0,
        }),
      ]);
      expect(probes.some(({ path }) => path.startsWith('/export/game/'))).toBe(true);
      expect(
        probes.filter(({ path }) => path.startsWith('/gamepix-')).map(({ path }) => path),
      ).toHaveLength(6);
    });
  });
});
