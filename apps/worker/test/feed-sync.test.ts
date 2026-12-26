import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { INestApplicationContext } from '@nestjs/common';
import { PostgreSqlContainer, type StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import { RedisContainer, type StartedRedisContainer } from '@testcontainers/redis';
import { applyMigrations, createPrismaClient, type Prisma, type PrismaClient } from '@wgp/db';
import { BullMqJobQueue, type JobName, type JobPayloads } from '@wgp/jobs';
import { captureLogs, freePort } from '@wgp/observability/testing';
import { Job, Queue, QueueEvents } from 'bullmq';
import { Redis } from 'ioredis';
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
import { gamepixQualityFloor, handLists } from '../src/feed-sync/filters.js';
import { playgamaAdapter, type PlaygamaEntry } from '../src/feed-sync/playgama-source.js';
import { syncFeed as syncFeedRun } from '../src/feed-sync/sync-feed.js';
import { queueJob } from '../src/queue-job.js';
import { createWorker } from '../src/worker.js';
import gamedistributionSample from './fixtures/gamedistribution-sample.json' with { type: 'json' };
import gamepixSample from './fixtures/gamepix-sample.json' with { type: 'json' };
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
      `https://static.playgama.com/game-${id}/icon/square.png`,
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
  let cachePurgeQueue: Queue;
  let healthCheckQueue: Queue;
  let catalog: unknown[];
  let downloadError: Error | undefined;
  let playgamaDownloads = 0;
  let deadGamePages: Set<string>;
  let stderr: MockInstance<typeof process.stderr.write>;
  const gamePages = createServer((request, response) =>
    response.writeHead(deadGamePages.has(request.url ?? '') ? 404 : 200).end(),
  );

  beforeAll(async () => {
    [postgres, redis] = await Promise.all([
      new PostgreSqlContainer('postgres:18-alpine').start(),
      new RedisContainer('redis:8-alpine').start(),
      new Promise<void>((resolve) => gamePages.listen(0, '127.0.0.1', resolve)),
    ]);
    const databaseUrl = postgres.getConnectionUri();
    const connection = { url: redis.getConnectionUrl() };
    applyMigrations(databaseUrl);
    await startWorker();
    jobQueue = new BullMqJobQueue(connection.url, () => undefined);
    prisma = createPrismaClient(databaseUrl);
    feedSyncQueue = new Queue('feed-sync', { connection });
    feedSyncEvents = new QueueEvents('feed-sync', { connection });
    cachePurgeQueue = new Queue('cache-purge', { connection });
    healthCheckQueue = new Queue('health-check', { connection });
    await feedSyncEvents.waitUntilReady();
  });

  afterAll(async () => {
    await worker?.close();
    await jobQueue?.close();
    await feedSyncQueue?.close();
    await feedSyncEvents?.close();
    await cachePurgeQueue?.close();
    await healthCheckQueue?.close();
    await prisma?.$disconnect();
    await new Promise<void>((resolve) => gamePages.close(() => resolve()));
    await Promise.all([postgres?.stop(), redis?.stop()]);
  });

  beforeEach(async () => {
    await prisma.$executeRaw`TRUNCATE chat_reports, chat_messages, room_members, rooms, admin_actions, favorites, play_history, ratings, play_events, game_stats_daily, reports, challenges, game_categories, game_tags, categories, tags, game_health_checks, health_check_runs, feed_sync_runs, games, feeds`;
    await cachePurgeQueue.obliterate({ force: true });
    await healthCheckQueue.obliterate({ force: true });
    catalog = playgamaSample;
    downloadError = undefined;
    deadGamePages = new Set();
    stderr = vi.spyOn(process.stderr, 'write');
  });

  afterEach(async () => {
    stderr.mockRestore();
    await healthChecksFinished();
  });

  async function healthChecksFinished(): Promise<void> {
    await vi.waitFor(
      async () =>
        expect(await healthCheckQueue.getJobCountByTypes('waiting', 'active', 'delayed')).toBe(0),
      { timeout: 20_000, interval: 100 },
    );
  }

  function feedSyncLogs(): unknown[] {
    return stderr.mock.calls
      .flatMap(([chunk]) => String(chunk).split('\n'))
      .filter((line) => line.includes('"context":"FeedSync"'))
      .map((line): unknown => JSON.parse(line));
  }

  async function refusingWrites(table: 'games' | 'feed_sync_runs', run: () => Promise<void>) {
    await prisma.$executeRawUnsafe(
      `CREATE FUNCTION refuse_write() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'writes to ${table} refused'; END $$`,
    );
    await prisma.$executeRawUnsafe(
      `CREATE TRIGGER refuse_write BEFORE INSERT OR UPDATE ON ${table} FOR EACH ROW EXECUTE FUNCTION refuse_write()`,
    );
    try {
      await run();
    } finally {
      await prisma.$executeRawUnsafe(`DROP TRIGGER refuse_write ON ${table}`);
      await prisma.$executeRawUnsafe('DROP FUNCTION refuse_write');
    }
  }

  async function deadLetterOf<N extends JobName>(
    name: N,
    payload: JobPayloads[N],
  ): Promise<unknown> {
    const deadLetters = new Queue(`${name}-dlq`, {
      connection: { url: redis.getConnectionUrl() },
    });
    try {
      await jobQueue.add(name, payload);
      let deadLetter: unknown;
      await vi.waitFor(
        async () => {
          [deadLetter] = (await deadLetters.getWaiting()).map((job): unknown => job.data);
          expect(deadLetter).toBeDefined();
        },
        { timeout: 15_000, interval: 250 },
      );
      return deadLetter;
    } finally {
      await deadLetters.drain();
      await deadLetters.close();
    }
  }

  async function startWorker(extraEnv: Record<string, string> = {}): Promise<void> {
    await worker?.close();
    worker = await createWorker(
      loadEnv({
        DATABASE_URL: postgres.getConnectionUri(),
        REDIS_URL: redis.getConnectionUrl(),
        INDEXNOW_ENDPOINT: 'http://127.0.0.1:9/indexnow',
        PLAYGAMA_FEED: 'on',
        PLAYGAMA_GAME_ORIGIN: `http://127.0.0.1:${(gamePages.address() as AddressInfo).port}`,
        GAMEPIX_GAME_ORIGIN: `http://127.0.0.1:${(gamePages.address() as AddressInfo).port}`,
        ...extraEnv,
      }),
      {
        Playgama: async () => {
          playgamaDownloads += 1;
          if (downloadError) {
            throw downloadError;
          }
          return catalog;
        },
      },
    );
  }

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
      squareThumbnailUrl:
        'https://static.playgama.com/p-img/pg/mahjong-lines/icon/c414c10941374924b807e56c0676f190?width=448',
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
        squareThumbnailUrl: null,
        orientation: 'portrait',
        playsOnPhone: false,
        playsOnPc: true,
        hasInGamePurchases: true,
      }),
    ]);
  });

  it("keeps an admin's own text and still refreshes the Feed's text", async () => {
    catalog = [playgamaEntry('1')];
    await syncFeed('Playgama');
    await prisma.game.updateMany({
      data: { descriptionOverride: 'Our words', howToPlayOverride: 'Our rules' },
    });

    catalog = [playgamaEntry('1', { description: 'New description', howToPlayText: 'New rules' })];
    await syncFeed('Playgama');

    expect(await prisma.game.findMany()).toEqual([
      expect.objectContaining({
        description: 'New description',
        howToPlay: 'New rules',
        descriptionOverride: 'Our words',
        howToPlayOverride: 'Our rules',
      }),
    ]);
  });

  it('picks the square and 16:9 art by the /icon/ path wherever they sit in the list, and stores null without square art', async () => {
    catalog = [
      playgamaEntry('1'),
      playgamaEntry('2', {
        images: [
          'https://static.playgama.com/game-2/icon/square.png',
          'https://static.playgama.com/game-2/big.png',
        ],
      }),
      playgamaEntry('3', { images: ['https://static.playgama.com/game-3/big.png?from=/icon/'] }),
    ];

    await syncFeed('Playgama');

    expect(
      await prisma.game.findMany({
        orderBy: { feedGameId: 'asc' },
        select: { feedGameId: true, thumbnailUrl: true, squareThumbnailUrl: true },
      }),
    ).toEqual([
      {
        feedGameId: '1',
        thumbnailUrl: expect.not.stringContaining('/icon/'),
        squareThumbnailUrl: 'https://static.playgama.com/game-1/icon/square.png',
      },
      {
        feedGameId: '2',
        thumbnailUrl: 'https://static.playgama.com/game-2/big.png',
        squareThumbnailUrl: 'https://static.playgama.com/game-2/icon/square.png',
      },
      {
        feedGameId: '3',
        thumbnailUrl: 'https://static.playgama.com/game-3/big.png?from=/icon/',
        squareThumbnailUrl: null,
      },
    ]);
  });

  async function thumbnailKeys(feedName: string) {
    return prisma.game.findMany({
      where: { feed: { name: feedName } },
      orderBy: { feedGameId: 'asc' },
      select: { feedGameId: true, thumbnailKey: true, squareThumbnailKey: true },
    });
  }

  async function keyEveryGame(): Promise<void> {
    await prisma.game.updateMany({
      data: {
        thumbnailKey: 'thumbnails/v1/old/wide',
        squareThumbnailKey: 'thumbnails/v1/old/square',
      },
    });
  }

  it("clears a Thumbnail copy's key when the Feed changes that image, and keeps the keys of unchanged images", async () => {
    catalog = [playgamaEntry('1'), playgamaEntry('2'), playgamaEntry('3')];
    await syncFeed('Playgama');
    await keyEveryGame();

    catalog = [
      playgamaEntry('1', {
        images: [
          'https://static.playgama.com/game-1/big-v2.png',
          'https://static.playgama.com/game-1/icon/square.png',
        ],
      }),
      playgamaEntry('2', {
        images: [
          'https://static.playgama.com/game-2/big.png',
          'https://static.playgama.com/game-2/icon/square-v2.png',
        ],
      }),
      playgamaEntry('3', { title: 'Game 3 Renamed' }),
    ];
    await syncFeed('Playgama');

    expect(await thumbnailKeys('Playgama')).toEqual([
      { feedGameId: '1', thumbnailKey: null, squareThumbnailKey: 'thumbnails/v1/old/square' },
      { feedGameId: '2', thumbnailKey: 'thumbnails/v1/old/wide', squareThumbnailKey: null },
      {
        feedGameId: '3',
        thumbnailKey: 'thumbnails/v1/old/wide',
        squareThumbnailKey: 'thumbnails/v1/old/square',
      },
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
    const catalogNow = () =>
      Promise.all([
        prisma.game.findMany({ orderBy: { id: 'asc' } }),
        prisma.gameCategory.findMany({ orderBy: [{ gameId: 'asc' }, { categoryId: 'asc' }] }),
        prisma.gameTag.findMany({ orderBy: [{ gameId: 'asc' }, { tagId: 'asc' }] }),
        prisma.category.findMany({ orderBy: { id: 'asc' } }),
        prisma.tag.findMany({ orderBy: { id: 'asc' } }),
      ]);
    const before = await catalogNow();

    await syncFeed('Playgama');

    expect(before[0]).toHaveLength(10);
    expect(before[1].length).toBeGreaterThan(10);
    expect(before[2].length).toBeGreaterThan(10);
    expect(await catalogNow()).toEqual(before);
    expect(
      await prisma.feedSyncRun.findFirstOrThrow({ orderBy: { startedAt: 'desc' } }),
    ).toMatchObject({ status: 'ok', added: 0, updated: 0 });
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
      data: {
        status: 'hidden',
        hiddenReason: 'manual',
        slug: 'mahjong-lines-classic',
        title: 'Old Title',
      },
    });

    await syncFeed('Playgama');

    expect(await prisma.game.findUniqueOrThrow({ where: { id: hidden.id } })).toMatchObject({
      status: 'hidden',
      slug: 'mahjong-lines-classic',
      title: 'Mahjong Lines',
      publishedAt: hidden.publishedAt,
    });
  });

  async function statuses(): Promise<[string, string, string | null][]> {
    const games = await prisma.game.findMany({ orderBy: { feedGameId: 'asc' } });
    return games.map((game) => [game.feedGameId, game.status, game.hiddenReason]);
  }

  it('never changes a manual Game, and lets a sync reason replace broken while a clean broken Game stays broken', async () => {
    const entries = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'].map((id) => playgamaEntry(id));
    catalog = [...entries, playgamaEntry('x'), playgamaEntry('y')];
    await syncFeed('Playgama');
    await healthChecksFinished();
    const set = (feedGameId: string, data: Prisma.GameUpdateManyMutationInput) =>
      prisma.game.updateMany({ where: { feedGameId }, data });
    await set('a', { status: 'hidden', hiddenReason: 'manual' });
    await set('b', { status: 'hidden', hiddenReason: 'manual' });
    await set('x', { status: 'hidden', hiddenReason: 'manual' });
    await set('c', { status: 'broken' });
    await set('d', { status: 'broken' });
    await set('y', { status: 'broken' });
    deadGamePages.add('/export/game/game-c');

    catalog = [
      playgamaEntry('a'),
      playgamaEntry('b', { title: 'Skibidi Mansion' }),
      playgamaEntry('c'),
      playgamaEntry('d', { title: 'Skibidi Tower' }),
      ...entries.slice(4),
    ];
    await syncFeed('Playgama');
    await syncFeed('Playgama');

    expect(
      (await statuses()).filter(([id]) => ['a', 'b', 'c', 'd', 'x', 'y'].includes(id)),
    ).toEqual([
      ['a', 'hidden', 'manual'],
      ['b', 'hidden', 'manual'],
      ['c', 'broken', null],
      ['d', 'hidden', 'brand'],
      ['x', 'hidden', 'manual'],
      ['y', 'hidden', 'removedFromFeed'],
    ]);
  });

  it('keeps a broken Game off the site for an admin to check when its filter clears or it returns to the Feed', async () => {
    const all = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j'].map((id) => playgamaEntry(id));
    catalog = all;
    await syncFeed('Playgama');
    await healthChecksFinished();
    await prisma.game.updateMany({
      where: { feedGameId: { in: ['a', 'b'] } },
      data: { status: 'broken' },
    });
    const held = async () =>
      (
        await prisma.game.findMany({
          where: { feedGameId: { in: ['a', 'b', 'c', 'd'] } },
          orderBy: { feedGameId: 'asc' },
        })
      ).map((game) => [game.feedGameId, game.status, game.hiddenReason, game.hiddenWhileBroken]);

    catalog = [
      playgamaEntry('a', { title: 'Skibidi Arena' }),
      playgamaEntry('c', { title: 'Skibidi Castle' }),
      ...all.slice(4),
    ];
    await syncFeed('Playgama');
    expect(await held()).toEqual([
      ['a', 'hidden', 'brand', true],
      ['b', 'hidden', 'removedFromFeed', true],
      ['c', 'hidden', 'brand', false],
      ['d', 'hidden', 'removedFromFeed', false],
    ]);

    catalog = all;
    await syncFeed('Playgama');
    await syncFeed('Playgama');
    expect(await held()).toEqual([
      ['a', 'broken', null, true],
      ['b', 'broken', null, true],
      ['c', 'active', null, false],
      ['d', 'active', null, false],
    ]);
  });

  it('keeps a Game broken when the reported-Games check marks it broken while a sync is changing it', async () => {
    catalog = [playgamaEntry('a'), playgamaEntry('b')];
    await syncFeed('Playgama');
    await healthChecksFinished();
    catalog = [playgamaEntry('a', { title: 'Renamed A' }), playgamaEntry('b')];
    const checkedDuringSync = prisma.$extends({
      query: {
        game: {
          async update({ args, query }) {
            await prisma.game.updateMany({
              where: { feedGameId: 'a', status: 'active' },
              data: { status: 'broken' },
            });
            return query(args);
          },
        },
      },
    });

    await syncFeedRun(
      checkedDuringSync as unknown as PrismaClient,
      'Playgama',
      playgamaAdapter(async () => catalog),
    );

    expect(await prisma.game.findFirstOrThrow({ where: { feedGameId: 'a' } })).toMatchObject({
      title: 'Renamed A',
      status: 'broken',
      hiddenReason: null,
    });
  });

  it("keeps an admin's hide over a new filter reason, a health check's broken and an admin's Same-screen mark made while the run is writing", async () => {
    catalog = ['a', 'b', 'c'].map((id) => playgamaEntry(id));
    await syncFeed('Playgama');
    await healthChecksFinished();
    catalog = [
      playgamaEntry('a', { title: 'Skibidi Arena', description: 'New text a' }),
      playgamaEntry('b', { description: 'New text b' }),
      playgamaEntry('c', { description: 'New text c' }),
    ];
    let changedMidRun = false;
    const racing = prisma.$extends({
      query: {
        game: {
          async findMany({ args, query }) {
            const games = await query(args);
            if (!changedMidRun && args.where?.feedId !== undefined) {
              changedMidRun = true;
              const set = (feedGameId: string, data: Prisma.GameUpdateManyMutationInput) =>
                prisma.game.updateMany({ where: { feedGameId }, data });
              await set('a', { status: 'hidden', hiddenReason: 'manual', featured: false });
              await set('b', { status: 'broken' });
              await set('c', { sameScreenTwoPlayer: true, sameScreenTwoPlayerOverride: true });
            }
            return games;
          },
        },
      },
    });

    await syncFeedRun(
      racing as unknown as PrismaClient,
      'Playgama',
      playgamaAdapter(async () => catalog),
    );

    expect(changedMidRun).toBe(true);
    const games = await prisma.game.findMany({ orderBy: { feedGameId: 'asc' } });
    expect(
      games.map(({ feedGameId, status, hiddenReason, sameScreenTwoPlayer, description }) => [
        feedGameId,
        status,
        hiddenReason,
        sameScreenTwoPlayer,
        description,
      ]),
    ).toEqual([
      ['a', 'hidden', 'manual', false, 'New text a'],
      ['b', 'broken', null, false, 'New text b'],
      ['c', 'active', null, true, 'New text c'],
    ]);
  });

  it('hides brand, not Family-safe and off-host Games with their reason and keeps the rest active', async () => {
    catalog = [
      playgamaEntry('a', { title: 'Sprunki Adventure 3' }),
      playgamaEntry('b', { slug: 'italian-brainrot-merge' }),
      playgamaEntry('c', { title: 'Pokémon Catcher' }),
      playgamaEntry('d', { title: 'Haunted House', genres: ['horror'] }),
      playgamaEntry('e', { tags: ['dating-games'] }),
      playgamaEntry('f', { title: 'Lucky Casino Night' }),
      playgamaEntry('g', { slug: 'drunk-wrestlers' }),
      playgamaEntry('h', { gameURL: 'https://html5.gamedistribution.com/abc/' }),
      playgamaEntry('i', { gameURL: 'https://notplaygama.com/export/game/game-i' }),
      playgamaEntry('j', { gameURL: 'https://cdn.playgama.com/export/game/game-j' }),
      playgamaEntry('k', {
        title: 'Supersonic Bloodhound Kissing Booth',
        tags: ['marionette-games'],
      }),
    ];

    await syncFeed('Playgama');

    expect(await statuses()).toEqual([
      ['a', 'hidden', 'brand'],
      ['b', 'hidden', 'brand'],
      ['c', 'hidden', 'brand'],
      ['d', 'hidden', 'notFamilySafe'],
      ['e', 'hidden', 'notFamilySafe'],
      ['f', 'hidden', 'notFamilySafe'],
      ['g', 'hidden', 'notFamilySafe'],
      ['h', 'hidden', 'unsupportedHost'],
      ['i', 'hidden', 'unsupportedHost'],
      ['j', 'active', null],
      ['k', 'active', null],
    ]);
  });

  it('gives brand before not-family-safe before unsupported-host, and keeps zombie and gun Games', async () => {
    const offHost = 'https://html5.gamedistribution.com/abc/';
    catalog = [
      playgamaEntry('a', { title: 'Skibidi Horror Casino', gameURL: offHost }),
      playgamaEntry('b', { title: 'Scary Night', gameURL: offHost }),
      playgamaEntry('c', { title: 'Zombie Gun Squad', tags: ['zombie-games', 'gun-games'] }),
    ];

    await syncFeed('Playgama');

    expect(await statuses()).toEqual([
      ['a', 'hidden', 'brand'],
      ['b', 'hidden', 'notFamilySafe'],
      ['c', 'active', null],
    ]);
  });

  it('hides the hand-listed lookalikes as brand and keeps allowlisted Games active', async () => {
    catalog = [
      playgamaEntry('109413', { title: 'Steve parkour in mine' }),
      playgamaEntry('112101', { title: 'Grand Shift Auto' }),
      playgamaEntry('108567', {
        title: 'Mystery of the Old House: Hidden Objects',
        tags: ['horror-for-kids'],
      }),
    ];

    await syncFeed('Playgama');

    expect(await statuses()).toEqual([
      ['108567', 'active', null],
      ['109413', 'hidden', 'brand'],
      ['112101', 'hidden', 'brand'],
    ]);
  });

  it('flags the hand-listed Same-screen 2-player Games, clears the flag on the rest and changes nothing on a second run', async () => {
    await syncFeed('Playgama');
    await prisma.game.update({
      where: { slug: 'master-chess' },
      data: { sameScreenTwoPlayer: false },
    });
    await prisma.game.update({
      where: { slug: 'golf-orbit' },
      data: { sameScreenTwoPlayer: true },
    });
    const flagged = async () =>
      (
        await prisma.game.findMany({
          where: { sameScreenTwoPlayer: true },
          orderBy: { feedGameId: 'asc' },
          select: { feedGameId: true },
        })
      ).map(({ feedGameId }) => feedGameId);

    await syncFeed('Playgama');
    const afterFirstRun = await prisma.game.findMany({ orderBy: { id: 'asc' } });
    await syncFeed('Playgama');

    expect(await flagged()).toEqual(['86262', '98051']);
    expect(await prisma.game.findMany({ orderBy: { id: 'asc' } })).toEqual(afterFirstRun);
    expect(
      await prisma.feedSyncRun.findFirstOrThrow({ orderBy: { startedAt: 'desc' } }),
    ).toMatchObject({ status: 'ok', added: 0, updated: 0 });
  });

  it("keeps an admin's Same-screen 2-player mark and unmark over the hand list and changes nothing on a second run", async () => {
    await syncFeed('Playgama');
    await prisma.game.update({
      where: { slug: 'golf-orbit' },
      data: { sameScreenTwoPlayer: false, sameScreenTwoPlayerOverride: true },
    });
    await prisma.game.update({
      where: { slug: 'master-chess' },
      data: { sameScreenTwoPlayer: true, sameScreenTwoPlayerOverride: false },
    });
    const flagged = async () =>
      (
        await prisma.game.findMany({
          where: { sameScreenTwoPlayer: true },
          orderBy: { slug: 'asc' },
          select: { slug: true },
        })
      ).map(({ slug }) => slug);

    await syncFeed('Playgama');
    const afterFirstRun = await prisma.game.findMany({ orderBy: { id: 'asc' } });
    await syncFeed('Playgama');

    expect(await flagged()).toEqual(['backgammon', 'golf-orbit']);
    expect(await prisma.game.findMany({ orderBy: { id: 'asc' } })).toEqual(afterFirstRun);
    expect(
      await prisma.feedSyncRun.findFirstOrThrow({ orderBy: { startedAt: 'desc' } }),
    ).toMatchObject({ status: 'ok', added: 0, updated: 0 });
  });

  const swipeSuggested = async () =>
    (
      await prisma.game.findMany({
        where: { swipeFeedSuggested: true },
        orderBy: { feedGameId: 'asc' },
        select: { feedGameId: true },
      })
    ).map(({ feedGameId }) => feedGameId);

  const swipeRanks = async () =>
    Object.fromEntries(
      (
        await prisma.game.findMany({
          where: { swipeFeedRank: { not: null } },
          select: { feedGameId: true, swipeFeedRank: true },
        })
      ).map(({ feedGameId, swipeFeedRank }) => [feedGameId, swipeFeedRank]),
    );

  it('suggests the phone, upright, tap-only Games for the swipe feed, never writes the approval and changes nothing on a second run', async () => {
    await syncFeed('Playgama');
    await prisma.game.update({
      where: { slug: 'golf-orbit' },
      data: { swipeFeedApproved: true },
    });
    await prisma.game.update({
      where: { slug: 'word-finder' },
      data: { swipeFeedSuggested: true, swipeFeedApproved: false },
    });

    await syncFeed('Playgama');
    const afterFirstRun = await prisma.game.findMany({ orderBy: { id: 'asc' } });
    await syncFeed('Playgama');

    expect(await swipeSuggested()).toEqual(['117445', '118123', '118432', '86262', '99734']);
    expect(await swipeRanks()).toEqual({
      '117445': 2,
      '118123': 1,
      '118432': 1,
      '86262': 2,
      '99734': 2,
    });
    expect(await prisma.game.count({ where: { feedQuality: { not: null } } })).toBe(0);
    expect(
      (
        await prisma.game.findMany({
          where: { swipeFeedApproved: { not: null } },
          orderBy: { feedGameId: 'asc' },
          select: { feedGameId: true, swipeFeedApproved: true },
        })
      ).map(({ feedGameId, swipeFeedApproved }) => [feedGameId, swipeFeedApproved]),
    ).toEqual([
      ['117406', true],
      ['118618', false],
    ]);
    expect(await prisma.game.findMany({ orderBy: { id: 'asc' } })).toEqual(afterFirstRun);
    expect(
      await prisma.feedSyncRun.findFirstOrThrow({ orderBy: { startedAt: 'desc' } }),
    ).toMatchObject({ status: 'ok', added: 0, updated: 0 });
  });

  it('clears the swipe-feed suggestion when the Feed adds a clashing word, goes landscape-only or drops phones', async () => {
    await syncFeed('Playgama');
    const changes: Record<string, Partial<PlaygamaEntry>> = {
      '117445': { howToPlayText: 'Tap a tile, then drag it onto the stack' },
      '118432': { screenOrientation: { horizontal: true, vertical: false } },
      '86262': { mobileReady: ['For Desktop'] },
    };
    catalog = playgamaSample.map((entry) => ({ ...entry, ...changes[entry.id] }));

    await syncFeed('Playgama');

    expect(await swipeSuggested()).toEqual(['118123', '99734']);
    expect(await swipeRanks()).toEqual({ '118123': 1, '99734': 2 });
  });

  it('ranks a Game from its idle or clicker genre, not from tycoon, and turns away the Tag swipe', async () => {
    const quiet = { howToPlayText: 'Grow your garden' };
    catalog = [
      playgamaEntry('a', { ...quiet, genres: ['idle'] }),
      playgamaEntry('b', { ...quiet, genres: ['clicker'] }),
      playgamaEntry('c', { ...quiet, genres: ['tycoon'] }),
      playgamaEntry('d', { ...quiet, genres: ['idle'], tags: ['swipe-games'] }),
    ];

    await syncFeed('Playgama');

    expect(await swipeRanks()).toEqual({ a: 2, b: 2 });
  });

  it('stores a changed rank without counting the Game as updated or purging its page', async () => {
    await syncFeed('Playgama');
    await prisma.game.update({
      where: { slug: 'mahjong-lines' },
      data: {
        swipeFeedSuggested: false,
        swipeFeedRank: null,
        swipeFeedApproved: false,
        swipeFeedTurnedDownReason: 'notFun',
      },
    });
    const purges = (await cachePurgePayloads()).length;

    await syncFeed('Playgama');

    expect(await prisma.game.findUniqueOrThrow({ where: { slug: 'mahjong-lines' } })).toMatchObject(
      {
        swipeFeedSuggested: true,
        swipeFeedRank: 1,
        swipeFeedApproved: false,
        swipeFeedTurnedDownReason: 'notFun',
      },
    );
    expect(
      await prisma.feedSyncRun.findFirstOrThrow({ orderBy: { startedAt: 'desc' } }),
    ).toMatchObject({ status: 'ok', added: 0, updated: 0 });
    expect(await cachePurgePayloads()).toHaveLength(purges);
  });

  it('hides a Game missing from the download as removed-from-feed and recomputes it when it returns', async () => {
    const kept = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'].map((id) => playgamaEntry(id));
    const returning = [playgamaEntry('i'), playgamaEntry('j', { title: 'Casino Royale' })];
    const active = kept.map((entry): [string, string, null] => [entry.id, 'active', null]);
    catalog = [...kept, ...returning];
    await syncFeed('Playgama');

    catalog = kept;
    await syncFeed('Playgama');
    expect(await statuses()).toEqual([
      ...active,
      ['i', 'hidden', 'removedFromFeed'],
      ['j', 'hidden', 'removedFromFeed'],
    ]);

    catalog = [...kept, ...returning];
    await syncFeed('Playgama');
    expect(await statuses()).toEqual([
      ...active,
      ['i', 'active', null],
      ['j', 'hidden', 'notFamilySafe'],
    ]);
  });

  it('leaves a Game untouched and counts it as failed when its entry is still downloaded but invalid', async () => {
    const entries = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j'].map((id) =>
      playgamaEntry(id),
    );
    catalog = entries;
    await syncFeed('Playgama');
    const before = await prisma.game.findFirstOrThrow({ where: { feedGameId: 'j' } });

    catalog = [...entries.slice(0, 9), playgamaEntry('j', { title: 'New Title', images: [] })];
    await syncFeed('Playgama');

    expect(await prisma.game.findFirstOrThrow({ where: { feedGameId: 'j' } })).toEqual(before);
    expect(
      await prisma.feedSyncRun.findFirstOrThrow({ orderBy: { startedAt: 'desc' } }),
    ).toMatchObject({ status: 'ok', entries: 9, failed: 1, updated: 0, hidden: 0 });
  });

  it('counts the Hidden Games of the Feed after the run, removed ones included and manual ones not', async () => {
    const entries = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j'].map((id) =>
      playgamaEntry(id, id === 'b' ? { title: 'Barbie Dreamhouse' } : {}),
    );
    catalog = entries;
    await syncFeed('Playgama');
    await prisma.game.updateMany({
      where: { feedGameId: 'c' },
      data: { status: 'hidden', hiddenReason: 'manual' },
    });

    catalog = entries.slice(0, 9);
    await syncFeed('Playgama');

    expect(
      (await prisma.feedSyncRun.findMany({ orderBy: { startedAt: 'asc' } })).map((run) => [
        run.hidden,
        run.updated,
      ]),
    ).toEqual([
      [1, 0],
      [2, 1],
    ]);
  });

  it('brings a Game back on the next run once its filter reason no longer applies', async () => {
    catalog = [playgamaEntry('1', { title: 'Blood Moon Racer' }), playgamaEntry('2')];
    await syncFeed('Playgama');
    await prisma.game.updateMany({
      where: { feedGameId: '2' },
      data: { status: 'hidden', hiddenReason: 'brand' },
    });

    catalog = [playgamaEntry('1', { title: 'Moon Racer' }), playgamaEntry('2')];
    await syncFeed('Playgama');

    expect(await statuses()).toEqual([
      ['1', 'active', null],
      ['2', 'active', null],
    ]);
  });

  it('records each run with its status, times and the Games it added and updated', async () => {
    const firstStart = new Date();
    await syncFeed('Playgama');

    catalog = [
      playgamaEntry('200000'),
      ...playgamaSample.map((entry) =>
        entry.id === '118432' ? { ...entry, title: 'Mahjong Lines Deluxe' } : entry,
      ),
    ];
    await syncFeed('Playgama');

    const runs = await prisma.feedSyncRun.findMany({
      orderBy: { startedAt: 'asc' },
      include: { feed: true },
    });
    expect(runs).toEqual([
      expect.objectContaining({
        status: 'ok',
        entries: 10,
        added: 10,
        updated: 0,
        hidden: 0,
        failed: 0,
        uncategorised: 0,
        warning: expect.stringMatching(/^PLAYGAMA_CLID is not set/),
      }),
      expect.objectContaining({ status: 'ok', entries: 11, added: 1, updated: 1, failed: 0 }),
    ]);
    expect(runs.map((run) => run.feed.name)).toEqual(['Playgama', 'Playgama']);
    for (const run of runs) {
      expect(run.startedAt.getTime()).toBeGreaterThanOrEqual(firstStart.getTime());
      expect(run.finishedAt.getTime()).toBeGreaterThanOrEqual(run.startedAt.getTime());
    }
    expect(runs[1]?.startedAt.getTime()).toBeGreaterThanOrEqual(runs[0]?.finishedAt.getTime() ?? 0);
  });

  it('skips entries with missing or malformed fields, counts them as failed and syncs the rest', async () => {
    const withoutId = { ...playgamaEntry('3'), id: undefined };
    catalog = [
      playgamaEntry('1'),
      withoutId,
      playgamaEntry('4', { slug: '' }),
      playgamaEntry('5', { title: '' }),
      playgamaEntry('6', { gameURL: 'http://playgama.com/export/game/game-6' }),
      playgamaEntry('7', { gameURL: 'not a url' }),
      playgamaEntry('8', { images: [] }),
      { ...playgamaEntry('9'), images: undefined },
      { ...playgamaEntry('10'), description: 42 },
      { ...playgamaEntry('11'), howToPlayText: ['rules'] },
      { ...playgamaEntry('12'), genres: 'puzzle' },
      { ...playgamaEntry('13'), tags: [7] },
      { ...playgamaEntry('14'), mobileReady: 'For Desktop' },
      { ...playgamaEntry('15'), screenOrientation: { horizontal: 'yes', vertical: false } },
      { ...playgamaEntry('16'), inGamePurchases: 'Maybe' },
      'not an entry',
      null,
      {
        ...playgamaEntry('2'),
        description: null,
        genres: ['puzzle'],
        tags: ['mahjong-games'],
        videos: [],
        gender: ['Male'],
      },
    ];

    await syncFeed('Playgama');

    expect(
      (await prisma.game.findMany({ orderBy: { feedGameId: 'asc' } })).map(
        (game) => game.feedGameId,
      ),
    ).toEqual(['1', '2']);
    expect(await prisma.feedSyncRun.findMany()).toEqual([
      expect.objectContaining({ status: 'ok', entries: 2, added: 2, failed: 16 }),
    ]);
  });

  it('skips an entry Postgres cannot store, counts it as failed and syncs the rest', async () => {
    catalog = [
      playgamaEntry('1'),
      playgamaEntry('2', { title: 'Nul\u0000Game' }),
      playgamaEntry('3', { description: 'About\u0000' }),
      playgamaEntry('4'.repeat(3000), {
        gameURL: 'https://playgama.com/export/game/four',
        images: ['https://static.playgama.com/four/big.png'],
      }),
      playgamaEntry('5'),
    ];

    await syncFeed('Playgama');

    expect(
      (await prisma.game.findMany({ orderBy: { feedGameId: 'asc' } })).map(
        (game) => game.feedGameId,
      ),
    ).toEqual(['1', '5']);
    expect(await prisma.feedSyncRun.findMany()).toEqual([
      expect.objectContaining({ status: 'ok', entries: 2, added: 2, failed: 3 }),
    ]);
  });

  it('cuts the slug of a very long title to at most 100 characters at a word break', async () => {
    const words = Array.from({ length: 1000 }, (_, index) => index.toString(36)).join(' ');
    catalog = [playgamaEntry('1', { title: words })];

    await syncFeed('Playgama');

    const { slug } = await prisma.game.findFirstOrThrow();
    expect(slug.length).toBeLessThanOrEqual(100);
    expect(slug.length).toBeGreaterThan(90);
    expect(words.replaceAll(' ', '-').startsWith(`${slug}-`)).toBe(true);
  });

  it('drops a Tag too long to store and syncs the Game with its other Tags', async () => {
    const longTag = Array.from({ length: 1500 }, (_, index) => index.toString(36)).join('-');
    catalog = [
      playgamaEntry('1', { tags: [longTag, 'puzzle-games'] }),
      playgamaEntry('2', { tags: ['puzzle-games'] }),
    ];

    await syncFeed('Playgama');

    expect(await prisma.feedSyncRun.findMany()).toEqual([
      expect.objectContaining({ status: 'ok', entries: 2, added: 2 }),
    ]);
    expect((await prisma.tag.findMany()).map(({ slug }) => slug)).toEqual(['puzzle']);
  });

  it('skips an entry whose text is too big to search and syncs the rest', async () => {
    const hugeDescription = Array.from({ length: 200_000 }, (_, index) => `w${index}`).join(' ');
    catalog = [playgamaEntry('1', { description: hugeDescription }), playgamaEntry('2')];

    await syncFeed('Playgama');

    expect((await prisma.game.findMany()).map(({ feedGameId }) => feedGameId)).toEqual(['2']);
    expect(await prisma.feedSyncRun.findMany()).toEqual([
      expect.objectContaining({ status: 'ok', entries: 1, added: 1, failed: 1 }),
    ]);
  });

  it('skips an entry whose URL passes the URL check but cannot be parsed and syncs the rest', async () => {
    catalog = [
      playgamaEntry('1', { gameURL: 'https://playgama\ufffd.com/export/game/game-1' }),
      playgamaEntry('2', { images: ['https://playgama\ufffd.com/game-2/big.png'] }),
      playgamaEntry('3'),
    ];

    await syncFeed('Playgama');

    expect((await prisma.game.findMany()).map(({ feedGameId }) => feedGameId)).toEqual(['3']);
    expect(await prisma.feedSyncRun.findMany()).toEqual([
      expect.objectContaining({ status: 'ok', entries: 1, added: 1, failed: 2 }),
    ]);
  });

  it('hides a removed Game when the Feed lists more Games than one query can name', async () => {
    const feed = await prisma.feed.create({ data: { name: 'Playgama' } });
    const ids = Array.from({ length: 33_000 }, (_, index) => String(index));
    await prisma.game.createMany({
      data: ids.map((id) => ({
        feedId: feed.id,
        feedGameId: id,
        slug: `game-${id}`,
        title: `Game ${id}`,
        description: `About Game ${id}`,
        howToPlay: `Play Game ${id}`,
        orientation: 'both' as const,
        playsOnPhone: true,
        playsOnPc: true,
        embedUrl: `https://playgama.com/export/game/game-${id}`,
        thumbnailUrl: `https://static.playgama.com/game-${id}/big.png`,
        squareThumbnailUrl: `https://static.playgama.com/game-${id}/icon/square.png`,
        publishedAt: new Date(),
      })),
    });
    catalog = ids.slice(1).map((id) => playgamaEntry(id));

    await syncFeedRun(
      prisma,
      'Playgama',
      playgamaAdapter(async () => catalog),
    );

    expect(await prisma.game.findFirstOrThrow({ where: { feedGameId: '0' } })).toMatchObject({
      status: 'hidden',
      hiddenReason: 'removedFromFeed',
    });
    expect(await prisma.game.count({ where: { status: 'active' } })).toBe(32_999);
  }, 90_000);

  it('changes nothing and records a failed run when under 80% of the last ok run is valid', async () => {
    await syncFeed('Playgama');
    const before = await prisma.game.findMany({ orderBy: { id: 'asc' } });

    catalog = [
      ...playgamaSample
        .slice(0, 6)
        .map((entry, index) => (index === 0 ? { ...entry, title: 'Renamed' } : entry)),
      playgamaEntry('200000'),
      playgamaEntry('200001', { title: '' }),
      playgamaEntry('200002', { images: [] }),
      playgamaEntry('200003', { gameURL: 'ftp://playgama.com/game' }),
    ];
    await syncFeed('Playgama');

    expect(await prisma.game.findMany({ orderBy: { id: 'asc' } })).toEqual(before);
    expect(await prisma.feedSyncRun.findMany({ orderBy: { startedAt: 'asc' } })).toEqual([
      expect.objectContaining({ status: 'ok', entries: 10 }),
      expect.objectContaining({
        status: 'failed',
        entries: 7,
        added: 0,
        updated: 0,
        failed: 3,
        warning: expect.stringMatching(/^PLAYGAMA_CLID is not set/),
      }),
    ]);
    expect(feedSyncLogs()).toEqual([
      expect.objectContaining({
        level: 'error',
        cause: 'safety stop',
        entries: 7,
        failed: 3,
        lastOkEntries: 10,
      }),
    ]);
  });

  it('proceeds when at least 80% of the last ok run is valid, ignoring failed runs', async () => {
    await syncFeed('Playgama');
    catalog = playgamaSample.slice(0, 7);
    await syncFeed('Playgama');

    catalog = [{ ...playgamaSample[0], title: 'Renamed' }, ...playgamaSample.slice(1, 8)];
    await syncFeed('Playgama');
    expect(
      await prisma.game.findFirstOrThrow({ where: { feedGameId: playgamaSample[0]?.id } }),
    ).toMatchObject({ title: 'Renamed' });

    catalog = playgamaSample.slice(0, 7);
    await syncFeed('Playgama');

    expect(
      (await prisma.feedSyncRun.findMany({ orderBy: { startedAt: 'asc' } })).map((run) => [
        run.status,
        run.entries,
      ]),
    ).toEqual([
      ['ok', 10],
      ['failed', 7],
      ['ok', 8],
      ['ok', 7],
    ]);
  });

  async function seedWalkingSkeletonGames(): Promise<string> {
    const feed = await prisma.feed.create({ data: { name: 'Playgama' } });
    for (const feedGameId of ['1', '2', '3', '4', '5']) {
      await prisma.game.create({
        data: {
          feedId: feed.id,
          feedGameId,
          slug: `walking-skeleton-${feedGameId}`,
          title: 'Walking Skeleton Game',
          embedUrl: 'https://playgama.com/export/game/walking-skeleton',
          thumbnailUrl: 'https://static.playgama.com/walking-skeleton.png',
          publishedAt: new Date(0),
        },
      });
    }
    return feed.id;
  }

  it.each([
    ['empty', []],
    ['all invalid', [playgamaEntry('1', { title: '' }), null]],
  ])(
    'changes nothing and records a failed run when the download is %s, even on a first run',
    async (_, download) => {
      await seedWalkingSkeletonGames();
      const before = await prisma.game.findMany({ orderBy: { id: 'asc' } });
      catalog = download;

      await syncFeed('Playgama');

      expect(await prisma.game.findMany({ orderBy: { id: 'asc' } })).toEqual(before);
      expect(await prisma.feedSyncRun.findMany()).toEqual([
        expect.objectContaining({ status: 'failed', entries: 0, failed: download.length }),
      ]);
    },
  );

  it('treats a Feed with Games but no earlier ok run as a first run', async () => {
    const feedId = await seedWalkingSkeletonGames();
    await prisma.feedSyncRun.create({
      data: {
        feedId,
        startedAt: new Date(),
        finishedAt: new Date(),
        status: 'failed',
        entries: 1000,
      },
    });
    catalog = [playgamaEntry('300'), playgamaEntry('200'), playgamaEntry('100')];

    await syncFeed('Playgama');

    const added = await prisma.game.findMany({
      where: { feedGameId: { in: ['100', '200', '300'] } },
      orderBy: { publishedAt: 'desc' },
    });
    expect(added.map((game) => game.feedGameId)).toEqual(['300', '200', '100']);
    expect(added.map((game) => game.publishedAt.getTime())).toEqual([
      added[0]?.publishedAt.getTime(),
      (added[0]?.publishedAt.getTime() ?? 0) - 1,
      (added[0]?.publishedAt.getTime() ?? 0) - 2,
    ]);
    expect(await prisma.feedSyncRun.findFirst({ orderBy: { startedAt: 'desc' } })).toMatchObject({
      status: 'ok',
      entries: 3,
      added: 3,
    });
    expect(
      await prisma.game.findMany({
        where: { feedGameId: { in: ['1', '2', '3', '4', '5'] } },
        select: { status: true, hiddenReason: true },
      }),
    ).toEqual(Array(5).fill({ status: 'hidden', hiddenReason: 'removedFromFeed' }));
  });

  it('stores embed URLs as Playgama gives them and warns when PLAYGAMA_CLID is not set', async () => {
    await syncFeed('Playgama');

    const embedUrls = (await prisma.game.findMany()).map((game) => game.embedUrl);
    expect(embedUrls).toHaveLength(10);
    for (const embedUrl of embedUrls) {
      expect(embedUrl).toMatch(/^https:\/\/playgama\.com\/export\/game\/[a-z-]+$/);
    }
    expect(await prisma.feedSyncRun.findFirstOrThrow()).toMatchObject({
      status: 'ok',
      warning:
        'PLAYGAMA_CLID is not set, so embed URLs carry no Playgama partner ID and plays are not credited to us',
    });
  });

  describe('with a Playgama partner ID', () => {
    afterEach(() => startWorker());

    it('appends ?clid= to every embed URL', async () => {
      await startWorker({ PLAYGAMA_CLID: 'test-clid-123' });

      await syncFeed('Playgama');

      expect(await prisma.game.findUnique({ where: { slug: 'mahjong-lines' } })).toMatchObject({
        embedUrl: 'https://playgama.com/export/game/mahjong-lines?clid=test-clid-123',
      });
      const embedUrls = (await prisma.game.findMany()).map((game) => game.embedUrl);
      expect(embedUrls).toHaveLength(10);
      for (const embedUrl of embedUrls) {
        expect(embedUrl).toMatch(
          /^https:\/\/playgama\.com\/export\/game\/[a-z-]+\?clid=test-clid-123$/,
        );
      }
      expect(await prisma.feedSyncRun.findFirstOrThrow()).toMatchObject({ warning: null });
    });

    it('moves every Game to a changed partner ID on the next run', async () => {
      await startWorker({ PLAYGAMA_CLID: 'test-clid-old' });
      await syncFeed('Playgama');
      const before = await prisma.game.findMany({ orderBy: { id: 'asc' } });

      await startWorker({ PLAYGAMA_CLID: 'test-clid-new' });
      await syncFeed('Playgama');

      const after = await prisma.game.findMany({ orderBy: { id: 'asc' } });
      expect(after.map((game) => game.slug)).toEqual(before.map((game) => game.slug));
      expect(after.find((game) => game.slug === 'mahjong-lines')?.embedUrl).toBe(
        'https://playgama.com/export/game/mahjong-lines?clid=test-clid-new',
      );
      for (const game of after) {
        expect(game.embedUrl).toMatch(/\?clid=test-clid-new$/);
      }
      expect(
        await prisma.feedSyncRun.findFirstOrThrow({ orderBy: { startedAt: 'desc' } }),
      ).toMatchObject({
        status: 'ok',
        added: 0,
        updated: 10,
        warning: null,
      });
    });
  });

  async function categoriesOf(feedGameId: string): Promise<string[]> {
    const links = await prisma.gameCategory.findMany({
      where: { game: { feedGameId } },
      select: { category: { select: { slug: true } } },
    });
    return links.map((link) => link.category.slug).sort();
  }

  it('creates the 17 Categories and puts a Game in every Category its genres map to', async () => {
    catalog = [playgamaEntry('1', { genres: ['puzzle', 'mahjong', 'car', 'two-player', 'easy'] })];

    await syncFeed('Playgama');

    expect(await categoriesOf('1')).toEqual([
      '2-player-multiplayer',
      'board-card',
      'puzzle',
      'racing-driving',
    ]);
    const categories = await prisma.category.findMany({
      orderBy: { slug: 'asc' },
      select: { slug: true, name: true },
    });
    expect(categories).toHaveLength(17);
    expect(categories).toEqual(
      expect.arrayContaining([
        { slug: 'dress-up-makeover', name: 'Dress-up & Makeover' },
        { slug: 'platformer-obby', name: 'Platformer & Obby' },
        { slug: 'word-quiz', name: 'Word & Quiz' },
      ]),
    );
  });

  it('gives each Category the name in the mapping file again on the next run', async () => {
    await syncFeed('Playgama');
    await prisma.category.update({ where: { slug: 'word-quiz' }, data: { name: 'Words' } });

    await syncFeed('Playgama');

    expect(await prisma.category.findUniqueOrThrow({ where: { slug: 'word-quiz' } })).toMatchObject(
      { name: 'Word & Quiz' },
    );
  });

  it('keeps a Game no genre maps active and counts it as uncategorised', async () => {
    catalog = [
      playgamaEntry('1', { genres: ['puzzle'] }),
      playgamaEntry('2', { genres: ['3d', 'funny'] }),
      playgamaEntry('3', { genres: [] }),
    ];

    await syncFeed('Playgama');

    expect(await statuses()).toEqual([
      ['1', 'active', null],
      ['2', 'active', null],
      ['3', 'active', null],
    ]);
    expect(await categoriesOf('2')).toEqual([]);
    expect(await prisma.feedSyncRun.findFirstOrThrow()).toMatchObject({ uncategorised: 2 });
  });

  async function tagsOf(feedGameId: string): Promise<string[]> {
    const links = await prisma.gameTag.findMany({
      where: { game: { feedGameId } },
      select: { tag: { select: { slug: true } } },
    });
    return links.map((link) => link.tag.slug).sort();
  }

  it('makes Tags from Playgama tags without the trailing -games, named with spaces', async () => {
    catalog = [
      playgamaEntry('1', { tags: ['mahjong-solitaire-online', 'casual-games', 'mind-games'] }),
      playgamaEntry('2', { tags: ['casual-games', 'games-for-teens'] }),
    ];

    await syncFeed('Playgama');

    expect(await tagsOf('1')).toEqual(['casual', 'mahjong-solitaire-online', 'mind']);
    expect(await tagsOf('2')).toEqual(['casual', 'games-for-teens']);
    expect(
      await prisma.tag.findMany({ orderBy: { slug: 'asc' }, select: { slug: true, name: true } }),
    ).toEqual([
      { slug: 'casual', name: 'casual' },
      { slug: 'games-for-teens', name: 'games for teens' },
      { slug: 'mahjong-solitaire-online', name: 'mahjong solitaire online' },
      { slug: 'mind', name: 'mind' },
    ]);
  });

  it('drops brand, competitor, platform, technology and boys/girls Tags', async () => {
    catalog = [
      playgamaEntry('1', {
        tags: [
          'puzzle-games',
          'roblox-games',
          'roblox-tycoon',
          'minecraft-adventure',
          'italian-brainrot',
          'crazy-games',
          'unblocked',
          'kizi-games',
          'desktop-games',
          'android-games',
          'iphone-games',
          'webgl-games',
          'unity-games-online',
          'godot-games-online',
          '2d-games',
          '1-player-games',
          'ai-games',
          'borwser-games',
          'boys-games',
          'girls-games',
          'games-for-girls',
        ],
      }),
    ];

    await syncFeed('Playgama');

    expect(await tagsOf('1')).toEqual(['puzzle']);
    expect(await prisma.tag.count()).toBe(1);
  });

  it("replaces a Game's Category and Tag links when its genres or tags change", async () => {
    catalog = [
      playgamaEntry('1', { genres: ['puzzle', 'cards'], tags: ['casual-games', 'tiles-games'] }),
      playgamaEntry('2', { genres: ['racing'], tags: ['speed-games'] }),
      playgamaEntry('3', { genres: ['cooking'], tags: ['cake-games'] }),
    ];
    await syncFeed('Playgama');

    catalog = [
      playgamaEntry('1', { genres: ['puzzle', 'sports'], tags: ['casual-games', 'golf-games'] }),
      playgamaEntry('2', { genres: [], tags: [] }),
      playgamaEntry('3', { genres: ['cooking'], tags: ['cake-games'] }),
    ];
    await syncFeed('Playgama');

    expect(await categoriesOf('1')).toEqual(['puzzle', 'sports']);
    expect(await tagsOf('1')).toEqual(['casual', 'golf']);
    expect(await categoriesOf('2')).toEqual([]);
    expect(await tagsOf('2')).toEqual([]);
    expect(await categoriesOf('3')).toEqual(['cooking']);
    expect(
      await prisma.feedSyncRun.findFirstOrThrow({ orderBy: { startedAt: 'desc' } }),
    ).toMatchObject({ added: 0, updated: 2, uncategorised: 1 });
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
    expect(await deadLetterOf('feed-sync', { version: 1, feedName: 'Unknown Feed' })).toEqual({
      payload: { version: 1, feedName: 'Unknown Feed' },
      lastError: 'No source for Feed "Unknown Feed"',
      attempts: 3,
    });
    expect(await prisma.game.count()).toBe(0);
  }, 20_000);

  it('records a failed run for every attempt whose download fails, then dead-letters the job', async () => {
    await syncFeed('Playgama');
    const before = await prisma.game.findMany({ orderBy: { id: 'asc' } });
    downloadError = new Error('Playgama export answered HTTP 503 at offset 0');
    const attemptsStart = new Date();

    expect(await deadLetterOf('feed-sync', { version: 1, feedName: 'Playgama' })).toEqual({
      payload: { version: 1, feedName: 'Playgama' },
      lastError: 'Playgama export answered HTTP 503 at offset 0',
      attempts: 3,
    });

    expect(await prisma.game.findMany({ orderBy: { id: 'asc' } })).toEqual(before);
    const failedRuns = await prisma.feedSyncRun.findMany({ where: { status: 'failed' } });
    expect(failedRuns).toEqual(
      Array(3).fill(expect.objectContaining({ entries: 0, added: 0, updated: 0, failed: 0 })),
    );
    for (const run of failedRuns) {
      expect(run.startedAt.getTime()).toBeGreaterThanOrEqual(attemptsStart.getTime());
    }
    expect(feedSyncLogs()).toEqual(
      Array(3).fill(
        expect.objectContaining({
          level: 'error',
          requestId: expect.stringMatching(/^job:feed-sync:\d+$/),
          cause: 'download error',
          entries: 0,
          failed: 0,
          error: 'Playgama export answered HTTP 503 at offset 0',
        }),
      ),
    );
  }, 20_000);

  it('records a failed run with the download counts when writing the Games fails', async () => {
    catalog = [...playgamaSample, playgamaEntry('1', { title: '' })];

    await refusingWrites('games', async () => {
      expect(await deadLetterOf('feed-sync', { version: 1, feedName: 'Playgama' })).toMatchObject({
        lastError: expect.stringContaining('writes to games refused'),
      });
    });

    expect(await prisma.game.count()).toBe(0);
    expect(await prisma.feedSyncRun.findMany()).toEqual(
      Array(3).fill(
        expect.objectContaining({
          status: 'failed',
          entries: 10,
          failed: 1,
          added: 0,
          warning: expect.stringMatching(/^PLAYGAMA_CLID is not set/),
        }),
      ),
    );
    expect(feedSyncLogs()).toEqual(
      Array(3).fill(
        expect.objectContaining({
          cause: 'write error',
          entries: 10,
          failed: 1,
          error: expect.stringContaining('writes to games refused'),
        }),
      ),
    );
  }, 20_000);

  it('dead-letters the original error when its failed run cannot be recorded', async () => {
    downloadError = new Error('Playgama export answered HTTP 503 at offset 0');

    await refusingWrites('feed_sync_runs', async () => {
      expect(await deadLetterOf('feed-sync', { version: 1, feedName: 'Playgama' })).toMatchObject({
        lastError: 'Playgama export answered HTTP 503 at offset 0',
      });
    });

    expect(await prisma.feedSyncRun.count()).toBe(0);
    expect(feedSyncLogs()).toContainEqual(
      expect.objectContaining({
        message: 'Could not record the failed Feed sync run',
        error: expect.stringContaining('writes to feed_sync_runs refused'),
      }),
    );
  }, 20_000);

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

  it('queues one cache-purge naming the Games a sync added, updated or hid, and none when nothing changed', async () => {
    await syncFeed('Playgama');
    expect(await cachePurgePayloads()).toEqual([
      {
        version: 1,
        gameSlugs: [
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
        ],
      },
    ]);

    await syncFeed('Playgama');
    expect(await cachePurgePayloads()).toHaveLength(1);

    catalog = [
      ...playgamaSample
        .filter((entry) => entry.id !== '118432')
        .map((entry) => (entry.id === '86262' ? { ...entry, title: 'Master Chess 2' } : entry)),
      playgamaEntry('1'),
    ];
    await syncFeed('Playgama');
    expect((await cachePurgePayloads())[1]).toEqual({
      version: 1,
      gameSlugs: ['game-1', 'mahjong-lines', 'master-chess'],
    });
  });

  it('queues the cache-purge on the retry when queuing it failed after a sync that succeeded', async () => {
    await syncFeed('Playgama');
    catalog = playgamaSample.map((entry) =>
      entry.id === '86262' ? { ...entry, title: 'Master Chess 2' } : entry,
    );
    const redisClient = new Redis(redis.getConnectionUrl());
    const lastPurgeId = await redisClient.get('bull:cache-purge:id');
    await redisClient.set('bull:cache-purge:id', 'refused');
    const jobId = await jobQueue.add('feed-sync', { version: 1, feedName: 'Playgama' });
    try {
      await vi.waitFor(
        async () =>
          expect((await Job.fromId(feedSyncQueue, jobId))?.attemptsMade).toBeGreaterThan(0),
        { timeout: 10_000, interval: 50 },
      );
    } finally {
      await redisClient.set('bull:cache-purge:id', lastPurgeId ?? '0');
      redisClient.disconnect();
    }
    await (await Job.fromId(feedSyncQueue, jobId))?.waitUntilFinished(feedSyncEvents, 15_000);

    expect((await cachePurgePayloads()).slice(1)).toEqual([
      { version: 1, gameSlugs: ['master-chess'] },
    ]);
  }, 30_000);

  it('queues a health-check of the Feed after an ok run and after a failed run', async () => {
    await syncFeed('Playgama');
    downloadError = new Error('Playgama export answered HTTP 503 at offset 0');
    await deadLetterOf('feed-sync', { version: 1, feedName: 'Playgama' });

    const jobs = await healthCheckQueue.getJobs(['waiting', 'active', 'completed', 'failed']);
    expect(jobs.map((job): unknown => job.data)).toEqual(
      Array(4).fill({ version: 1, feedName: 'Playgama' }),
    );
  }, 20_000);

  describe("calling web's revalidate endpoint", () => {
    const revalidateSecret = 'test-revalidate-secret-0123456789abcdef';
    const webMaxLeftGames = 1000;
    const web = createServer((request, response) => {
      let body = '';
      request.on('data', (chunk: Buffer) => (body += chunk.toString()));
      request.on('end', () => {
        const parsed = body ? (JSON.parse(body) as { leftGameSlugs?: string[] }) : undefined;
        webCalls.push({
          method: request.method,
          url: request.url,
          authorization: request.headers.authorization,
          contentType: request.headers['content-type'],
          body: parsed,
        });
        const overWebLimit = (parsed?.leftGameSlugs?.length ?? 0) > webMaxLeftGames;
        response.writeHead(overWebLimit ? 400 : webStatus).end();
      });
    });
    let webCalls: {
      method?: string;
      url?: string;
      authorization?: string;
      contentType?: string;
      body?: unknown;
    }[];
    let webStatus: number;
    let stdout: MockInstance<typeof process.stdout.write>;

    function webUrl(): string {
      return `http://127.0.0.1:${(web.address() as AddressInfo).port}`;
    }

    function printed(): string {
      return JSON.stringify([...stdout.mock.calls, ...stderr.mock.calls]);
    }

    beforeAll(() => new Promise<void>((resolve) => web.listen(0, '127.0.0.1', resolve)));

    afterAll(() => new Promise<void>((resolve) => web.close(() => resolve())));

    beforeEach(async () => {
      webCalls = [];
      webStatus = 200;
      stdout = vi.spyOn(process.stdout, 'write');
      await startWorker({ WEB_INTERNAL_URL: webUrl(), REVALIDATE_SECRET: revalidateSecret });
    });

    afterEach(async () => {
      stdout.mockRestore();
      await startWorker();
    });

    it('posts to /api/revalidate with the bearer secret after a sync that changed Games', async () => {
      await syncFeed('Playgama');

      await vi.waitFor(
        () =>
          expect(webCalls).toEqual([
            {
              method: 'POST',
              url: '/api/revalidate',
              authorization: `Bearer ${revalidateSecret}`,
              contentType: 'application/json',
              body: { leftGameSlugs: [] },
            },
          ]),
        { timeout: 10_000, interval: 100 },
      );
    }, 15_000);

    it('names exactly the Games that are no longer active in leftGameSlugs', async () => {
      await syncFeed('Playgama');
      await healthChecksFinished();
      await vi.waitFor(() => expect(webCalls).toHaveLength(1), { timeout: 10_000, interval: 100 });
      await prisma.game.update({
        where: { slug: 'master-chess' },
        data: { status: 'hidden', hiddenReason: 'manual' },
      });
      await prisma.game.update({ where: { slug: 'backgammon' }, data: { status: 'broken' } });

      await jobQueue.add('cache-purge', {
        version: 1,
        gameSlugs: ['backgammon', 'golf-orbit', 'master-chess', 'no-such-game'],
      });

      await vi.waitFor(
        () =>
          expect(webCalls[1]?.body).toEqual({
            leftGameSlugs: ['backgammon', 'master-chess', 'no-such-game'],
          }),
        { timeout: 10_000, interval: 100 },
      );
    }, 15_000);

    it('names more Games than web takes in one call over several calls', async () => {
      const gameSlugs = Array.from({ length: 2500 }, (_, index) => `gone-${index}`);

      await jobQueue.add('cache-purge', { version: 1, gameSlugs });

      await vi.waitFor(
        () =>
          expect(
            webCalls.flatMap((call) => (call.body as { leftGameSlugs: string[] }).leftGameSlugs),
          ).toEqual(gameSlugs),
        { timeout: 10_000, interval: 100 },
      );
      expect(
        webCalls.map((call) => (call.body as { leftGameSlugs: string[] }).leftGameSlugs.length),
      ).toEqual([1000, 1000, 500]);
    }, 15_000);

    it('retries a refused call 3 times, then dead-letters it without ever printing the secret', async () => {
      webStatus = 401;

      expect(
        await deadLetterOf('cache-purge', { version: 1, gameSlugs: ['master-chess'] }),
      ).toEqual({
        payload: { version: 1, gameSlugs: ['master-chess'] },
        lastError: 'web answered HTTP 401 to POST /api/revalidate',
        attempts: 3,
      });
      expect(webCalls).toHaveLength(3);
      expect(printed()).not.toContain(revalidateSecret);
    }, 20_000);

    it('skips the call and says so when REVALIDATE_SECRET is empty', async () => {
      await startWorker({ WEB_INTERNAL_URL: webUrl(), REVALIDATE_SECRET: '' });

      await jobQueue.add('cache-purge', { version: 1, gameSlugs: ['master-chess'] });

      await vi.waitFor(() => expect(printed()).toContain('not refreshed'), {
        timeout: 10_000,
        interval: 100,
      });
      expect(webCalls).toEqual([]);
    }, 15_000);
  });

  describe('pinging IndexNow', () => {
    const indexNowKey = 'test-indexnow-key-0123';
    const siteUrl = 'https://playnest.test';
    const fake = createServer((request, response) => {
      let body = '';
      request.on('data', (chunk: Buffer) => (body += chunk.toString()));
      request.on('end', () => {
        calls.push({
          method: request.method,
          url: request.url,
          contentType: request.headers['content-type'],
          body: body ? (JSON.parse(body) as unknown) : undefined,
        });
        response.writeHead(request.url === '/indexnow' ? indexNowStatus : webStatus).end();
      });
    });
    let calls: { method?: string; url?: string; contentType?: string; body?: unknown }[];
    let webStatus: number;
    let indexNowStatus: number;
    let stdout: MockInstance<typeof process.stdout.write>;

    function fakeUrl(): string {
      return `http://127.0.0.1:${(fake.address() as AddressInfo).port}`;
    }

    function printed(): string {
      return JSON.stringify([...stdout.mock.calls, ...stderr.mock.calls]);
    }

    function indexingEnv(overrides: Record<string, string> = {}): Record<string, string> {
      return {
        WEB_INTERNAL_URL: fakeUrl(),
        REVALIDATE_SECRET: 'test-revalidate-secret-0123456789abcdef',
        SITE_URL: siteUrl,
        SITE_INDEXING: 'on',
        INDEXNOW_KEY: indexNowKey,
        INDEXNOW_ENDPOINT: `${fakeUrl()}/indexnow`,
        ...overrides,
      };
    }

    async function cachePurgeCompleted(): Promise<void> {
      await vi.waitFor(
        async () => expect(await cachePurgeQueue.getJobs(['completed'])).toHaveLength(1),
        { timeout: 10_000, interval: 100 },
      );
    }

    beforeAll(() => new Promise<void>((resolve) => fake.listen(0, '127.0.0.1', resolve)));

    afterAll(() => new Promise<void>((resolve) => fake.close(() => resolve())));

    beforeEach(() => {
      calls = [];
      webStatus = 200;
      indexNowStatus = 202;
      stdout = vi.spyOn(process.stdout, 'write');
      catalog = [
        playgamaEntry('1', { genres: ['puzzle', 'sports'], tags: ['casual-games', 'golf-games'] }),
        playgamaEntry('2', { genres: ['cooking'], tags: ['golf-games'] }),
        playgamaEntry('3', { genres: ['puzzle'], tags: ['golf-games'] }),
      ];
    });

    afterEach(async () => {
      stdout.mockRestore();
      await startWorker();
    });

    it.each([
      ['indexing is off', { SITE_INDEXING: 'off' }],
      ['indexing is unset', { SITE_INDEXING: '' }],
      ['no IndexNow key is set', { INDEXNOW_KEY: '' }],
      ['no SITE_URL is set', { SITE_URL: '' }],
    ])(
      'sends no ping when %s',
      async (_, overrides) => {
        await startWorker(indexingEnv(overrides));

        await syncFeed('Playgama');
        await cachePurgeCompleted();

        expect(calls.map(({ url }) => url)).toEqual(['/api/revalidate']);
      },
      15_000,
    );

    it("posts the changed Games and their listings on SITE_URL once, after refreshing web's cache, leaving out thin Tags", async () => {
      await startWorker(indexingEnv());

      await syncFeed('Playgama');
      await cachePurgeCompleted();

      expect(calls).toEqual([
        expect.objectContaining({ method: 'POST', url: '/api/revalidate' }),
        {
          method: 'POST',
          url: '/indexnow',
          contentType: 'application/json; charset=utf-8',
          body: {
            host: 'playnest.test',
            key: indexNowKey,
            urlList: [
              'https://playnest.test',
              'https://playnest.test/browse',
              'https://playnest.test/game/game-1',
              'https://playnest.test/game/game-2',
              'https://playnest.test/game/game-3',
              'https://playnest.test/category/cooking',
              'https://playnest.test/category/puzzle',
              'https://playnest.test/category/sports',
              'https://playnest.test/tag/golf',
            ],
          },
        },
      ]);
      expect(printed()).not.toContain(indexNowKey);
    }, 15_000);

    it('adds the Games like page of each changed Game with 8 or more close matches, and of none below 8', async () => {
      catalog = [
        ...Array.from({ length: 9 }, (_, index) =>
          playgamaEntry(String(index + 1), { genres: ['puzzle'], tags: ['golf-games'] }),
        ),
        playgamaEntry('10', { genres: ['cooking'], tags: ['golf-games'] }),
        playgamaEntry('11', { genres: ['cooking'], tags: ['golf-games'] }),
      ];
      await startWorker(indexingEnv());

      await syncFeed('Playgama');
      await cachePurgeCompleted();

      const { urlList } = calls.find(({ url }) => url === '/indexnow')?.body as {
        urlList: string[];
      };
      expect(urlList.filter((url) => url.includes('/games-like/'))).toEqual(
        Array.from(
          { length: 9 },
          (_, index) => `https://playnest.test/games-like/game-${index + 1}`,
        ),
      );
      expect(urlList).toContain('https://playnest.test/game/game-10');
    }, 15_000);

    it('adds the Games like pages of more changed Games than one query checks at a time', async () => {
      catalog = Array.from({ length: 1001 }, (_, index) =>
        playgamaEntry(String(index + 1), { genres: ['puzzle'], tags: ['golf-games'] }),
      );
      await startWorker(indexingEnv());

      await syncFeed('Playgama');
      await cachePurgeCompleted();

      const { urlList } = calls.find(({ url }) => url === '/indexnow')?.body as {
        urlList: string[];
      };
      expect(urlList.filter((url) => url.includes('/games-like/'))).toEqual(
        Array.from({ length: 1001 }, (_, index) => `game-${index + 1}`)
          .sort()
          .map((slug) => `https://playnest.test/games-like/${slug}`),
      );
    }, 60_000);

    it('still pings when web is not configured for refresh calls', async () => {
      await startWorker(indexingEnv({ WEB_INTERNAL_URL: '' }));

      await syncFeed('Playgama');
      await cachePurgeCompleted();

      expect(calls.map(({ url }) => url)).toEqual(['/indexnow']);
    }, 15_000);

    it('logs a refused ping without the key and completes the job without retrying', async () => {
      indexNowStatus = 403;
      await startWorker(indexingEnv());

      await syncFeed('Playgama');
      await cachePurgeCompleted();

      expect(calls.map(({ url }) => url)).toEqual(['/api/revalidate', '/indexnow']);
      await vi.waitFor(() => expect(printed()).toContain('IndexNow answered HTTP 403'), {
        timeout: 5_000,
        interval: 100,
      });
      expect(printed()).not.toContain(indexNowKey);
    }, 15_000);

    it('logs an unreachable IndexNow endpoint without the key and completes the job', async () => {
      await startWorker(indexingEnv({ INDEXNOW_ENDPOINT: 'http://127.0.0.1:9/indexnow' }));

      await syncFeed('Playgama');
      await cachePurgeCompleted();

      await vi.waitFor(() => expect(printed()).toContain('IndexNow ping failed'), {
        timeout: 5_000,
        interval: 100,
      });
      expect(printed()).not.toContain(indexNowKey);
    }, 15_000);

    it('sends no ping while the web refresh fails, and dead-letters the job', async () => {
      webStatus = 500;
      await startWorker(indexingEnv());

      expect(
        await deadLetterOf('cache-purge', { version: 1, gameSlugs: ['game-1'] }),
      ).toMatchObject({ attempts: 3 });
      expect(calls.map(({ url }) => url)).toEqual([
        '/api/revalidate',
        '/api/revalidate',
        '/api/revalidate',
      ]);
    }, 20_000);
  });

  describe('metrics', () => {
    let metricsUrl: string;

    beforeEach(async () => {
      const port = await freePort();
      metricsUrl = `http://127.0.0.1:${port}/metrics`;
      await startWorker({ METRICS_PORT: String(port) });
    });

    afterEach(() => startWorker());

    async function scrape(): Promise<string> {
      const response = await fetch(metricsUrl);
      expect(response.status).toBe(200);
      return response.text();
    }

    function sample(body: string, series: string): number | undefined {
      const line = body.split('\n').find((text) => text.startsWith(`${series} `));
      return line === undefined ? undefined : Number(line.slice(series.length + 1));
    }

    it('reports queue counts that match the queue, job outcomes and Feed sync runs by status', async () => {
      await syncFeed('Playgama');
      downloadError = new Error('Playgama export answered HTTP 503 at offset 0');
      const deadLetters = new Queue('feed-sync-dlq', {
        connection: { url: redis.getConnectionUrl() },
      });
      try {
        await deadLetters.drain();
        await jobQueue.add('feed-sync', { version: 1, feedName: 'Playgama' });
        await vi.waitFor(
          async () =>
            expect(sample(await scrape(), 'wgp_queue_dead_letter_jobs{queue="feed-sync"}')).toBe(1),
          { timeout: 15_000, interval: 250 },
        );
        await feedSyncQueue.pause();
        await jobQueue.add('feed-sync', { version: 1, feedName: 'Playgama' });
        await jobQueue.add('feed-sync', { version: 1, feedName: 'Playgama' });

        const body = await scrape();
        const counts = await feedSyncQueue.getJobCounts('waiting', 'active', 'delayed', 'failed');
        expect(counts.waiting).toBe(2);
        for (const [state, count] of Object.entries(counts)) {
          expect(sample(body, `wgp_queue_jobs{queue="feed-sync",state="${state}"}`)).toBe(count);
        }
        expect(sample(body, 'wgp_queue_jobs{queue="cache-purge",state="waiting"}')).toBe(
          await cachePurgeQueue.getWaitingCount(),
        );
        expect(sample(body, 'wgp_queue_dead_letter_jobs{queue="feed-sync"}')).toBe(
          await deadLetters.count(),
        );
        expect(sample(body, 'wgp_queue_dead_letter_jobs{queue="cache-purge"}')).toBe(0);
        expect(sample(body, 'wgp_jobs_total{job="feed-sync",outcome="completed"}')).toBe(1);
        expect(sample(body, 'wgp_jobs_total{job="feed-sync",outcome="retried"}')).toBe(2);
        expect(sample(body, 'wgp_jobs_total{job="feed-sync",outcome="dead_lettered"}')).toBe(1);
        expect(sample(body, 'wgp_feed_sync_runs_total{feed="Playgama",status="ok"}')).toBe(1);
        expect(sample(body, 'wgp_feed_sync_runs_total{feed="Playgama",status="failed"}')).toBe(3);
        expect(body).toContain('process_resident_memory_bytes');
      } finally {
        await feedSyncQueue.obliterate({ force: true });
        await feedSyncQueue.resume();
        await deadLetters.drain();
        await deadLetters.close();
      }
    }, 30_000);

    it('serves no metrics and says so in one start-up line without METRICS_PORT', async () => {
      const lines = await captureLogs(startWorker);
      expect(lines.filter((line) => 'metrics' in line)).toEqual([
        expect.objectContaining({ level: 'log', context: 'Metrics', metrics: 'off' }),
      ]);
      await expect(fetch(metricsUrl)).rejects.toThrow();
    });
  });

  describe('GamePix Feed', () => {
    let gamepixServer: Server;
    let gamepixFeedUrl: string;
    let gamepixItems: unknown[];

    const gamepixOrder = [
      'marble-garden',
      'pixel-pirates-run',
      'backgammon',
      'jelly-jump',
      'skibidi-tower-jump',
      'penalty-heroes',
      'midnight-manor',
      'rocket-rally',
      'paper-plane-drift',
      'tower-of-tiles',
      'cupcake-corner',
      'box-stacker',
    ];

    function startGamepixWorker(sid = 'test-sid'): Promise<void> {
      return startWorker({ GAMEPIX_SID: sid, GAMEPIX_FEED_URL: gamepixFeedUrl });
    }

    async function gamepixGames() {
      return prisma.game.findMany({
        where: { feed: { name: 'GamePix' } },
        orderBy: { publishedAt: 'desc' },
      });
    }

    beforeAll(async () => {
      const pageSize = 5;
      gamepixServer = createServer((request, response) => {
        const origin = `http://${request.headers.host ?? ''}`;
        const url = new URL(request.url ?? '/', origin);
        const page = Number(url.searchParams.get('page'));
        const lastPage = Math.max(1, Math.ceil(gamepixItems.length / pageSize));
        const pageUrl = (number: number) => {
          url.searchParams.set('page', String(number));
          return url.href;
        };
        response.writeHead(200, { 'content-type': 'application/json' });
        response.end(
          JSON.stringify({
            version: 'https://jsonfeed.org/version/1.1',
            title: 'GamePix',
            next_url: page < lastPage ? pageUrl(page + 1) : null,
            last_page_url: pageUrl(lastPage),
            items: gamepixItems.slice((page - 1) * pageSize, page * pageSize),
          }),
        );
      });
      await new Promise<void>((resolve) => gamepixServer.listen(0, '127.0.0.1', resolve));
      gamepixFeedUrl = `http://127.0.0.1:${(gamepixServer.address() as AddressInfo).port}/v2/json`;
    });

    beforeEach(async () => {
      gamepixItems = gamepixSample;
      await startGamepixWorker();
    });

    afterAll(async () => {
      await startWorker();
      await new Promise((resolve) => gamepixServer.close(resolve));
    });

    it('queues a GamePix health-check after an ok run and after a failed run', async () => {
      await syncFeed('GamePix');
      await startWorker({
        GAMEPIX_SID: 'test-sid',
        GAMEPIX_FEED_URL: 'http://127.0.0.1:9/v2/json',
      });
      await deadLetterOf('feed-sync', { version: 1, feedName: 'GamePix' });

      const jobs = await healthCheckQueue.getJobs(['waiting', 'active', 'completed', 'failed']);
      expect(jobs.map((job): unknown => job.data)).toEqual(
        Array(4).fill({ version: 1, feedName: 'GamePix' }),
      );
    }, 20_000);

    it('adds the valid sample Games with their GamePix columns and the sid on every embed URL', async () => {
      await syncFeed('GamePix');

      const games = await gamepixGames();
      expect(games.map((game) => game.slug).sort()).toEqual([...gamepixOrder].sort());
      expect(games.find((game) => game.slug === 'marble-garden')).toMatchObject({
        feedGameId: '40101',
        title: 'Marble Garden',
        description: 'Marble Garden is a made-up sample Game for tests.',
        howToPlay: null,
        orientation: 'portrait',
        playsOnPhone: true,
        playsOnPc: true,
        hasInGamePurchases: false,
        embedUrl: 'https://play.gamepix.com/marble-garden/embed?sid=test-sid',
        thumbnailUrl: 'https://img.gamepix.com/games/marble-garden/banner.png',
        squareThumbnailUrl: 'https://img.gamepix.com/games/marble-garden/icon.png',
        status: 'active',
      });
      expect(games.find((game) => game.slug === 'tower-of-tiles')).toMatchObject({
        feedGameId: '40104',
      });
      expect(games.find((game) => game.slug === 'cupcake-corner')).toMatchObject({
        orientation: null,
      });
      expect(games.find((game) => game.slug === 'paper-plane-drift')).toMatchObject({
        thumbnailUrl: 'https://img.gamepix.com/games/paper-plane-drift/icon.png',
        squareThumbnailUrl: null,
      });
      for (const game of games) {
        expect(new URL(game.embedUrl).searchParams.get('sid')).toBe('test-sid');
      }
      expect(await prisma.feedSyncRun.findMany({ include: { feed: true } })).toEqual([
        expect.objectContaining({
          feed: expect.objectContaining({ name: 'GamePix' }),
          status: 'ok',
          entries: 12,
          failed: 1,
          added: 12,
          uncategorised: 2,
          warning: null,
        }),
      ]);
    });

    it('ranks portrait GamePix Games 4 and Games without a stated orientation 5, and stores the quality score', async () => {
      gamepixItems = gamepixSample.map((item) =>
        item.namespace === 'rocket-rally' ? { ...item, orientation: 'all' } : item,
      );

      await syncFeed('GamePix');

      expect(await swipeRanks()).toEqual({
        '40101': 4,
        '40102': 5,
        '40104': 4,
        '40106': 5,
        '40107': 4,
        '40108': 4,
        '40110': 4,
        '40111': 4,
      });
      expect(await swipeSuggested()).toEqual(Object.keys(await swipeRanks()).sort());
      expect(
        await prisma.game.findUniqueOrThrow({ where: { slug: 'rocket-rally' } }),
      ).toMatchObject({ orientation: null, feedQuality: 0.74 });
    });

    it('publishes first-run Games one millisecond apart, best quality_score first', async () => {
      await syncFeed('GamePix');

      const games = await gamepixGames();
      expect(games.map((game) => game.slug)).toEqual(gamepixOrder);
      const newest = games[0]?.publishedAt.getTime() ?? 0;
      expect(games.map((game) => game.publishedAt.getTime())).toEqual(
        games.map((_, index) => newest - index),
      );
    });

    it('hides the brand, not Family-safe, off-host and low-quality sample Games with their reason', async () => {
      await syncFeed('GamePix');

      const hidden = (await gamepixGames())
        .filter((game) => game.status === 'hidden')
        .map((game) => [game.slug, game.hiddenReason])
        .sort();
      expect(hidden).toEqual([
        ['box-stacker', 'lowQuality'],
        ['jelly-jump', 'unsupportedHost'],
        ['midnight-manor', 'notFamilySafe'],
        ['skibidi-tower-jump', 'brand'],
      ]);
    });

    const gamepixBackgammon = () =>
      prisma.game.findFirstOrThrow({ where: { feedGameId: '40112' } });
    const playgamaBackgammon = () =>
      prisma.game.findFirstOrThrow({ where: { feedGameId: '98051' } });

    it('hides the GamePix Backgammon as duplicate while the Playgama Backgammon is active, under its own slug', async () => {
      await syncFeed('Playgama');
      await syncFeed('GamePix');

      expect(await playgamaBackgammon()).toMatchObject({
        slug: 'backgammon',
        status: 'active',
        hiddenReason: null,
      });
      expect(await gamepixBackgammon()).toMatchObject({
        slug: 'backgammon-2',
        status: 'hidden',
        hiddenReason: 'duplicate',
      });
    });

    it.each(['BACKGAMMON', 'Bäckgammon', 'Backgammon!', '  backgammon. '])(
      'counts the GamePix title %j as the same Game as the Playgama Backgammon',
      async (title) => {
        gamepixItems = gamepixSample.map((item) =>
          item.namespace === 'backgammon-classic' ? { ...item, title } : item,
        );
        await syncFeed('Playgama');
        await syncFeed('GamePix');

        expect(await gamepixBackgammon()).toMatchObject({
          status: 'hidden',
          hiddenReason: 'duplicate',
        });
      },
    );

    it('keeps a GamePix Game active when its title only resembles a Playgama title', async () => {
      gamepixItems = gamepixSample.map((item) =>
        item.namespace === 'backgammon-classic' ? { ...item, title: 'Backgammon 2' } : item,
      );
      await syncFeed('Playgama');
      await syncFeed('GamePix');

      expect(await gamepixBackgammon()).toMatchObject({ status: 'active', hiddenReason: null });
    });

    it.each([
      ['Шахматы!', 'Шахматы'],
      ['  ШАХМАТЫ. ', 'Шахматы'],
      ['麻将 3D!', '麻将 3D'],
    ])(
      'counts the GamePix title %j as the same Game as the Playgama title %j',
      async (gamepixTitle, playgamaTitle) => {
        catalog = playgamaSample.map((entry) =>
          entry.id === '98051' ? { ...entry, title: playgamaTitle } : entry,
        );
        gamepixItems = gamepixSample.map((item) =>
          item.namespace === 'backgammon-classic' ? { ...item, title: gamepixTitle } : item,
        );
        await syncFeed('Playgama');
        await syncFeed('GamePix');

        expect(await gamepixBackgammon()).toMatchObject({
          status: 'hidden',
          hiddenReason: 'duplicate',
        });
      },
    );

    const sharedStart = Array.from({ length: 30 }, (_, index) => `word${index}`).join(' ');
    it.each([
      ['Тетрис', 'Судоку'],
      ['Тетрис 2', 'Судоку 2'],
      ['俄罗斯方块 3D', '麻将 3D'],
      [`${sharedStart} Red`, `${sharedStart} Blue`],
    ])(
      'keeps a GamePix Game active when its title %j only shares a slug with the Playgama title %j',
      async (gamepixTitle, playgamaTitle) => {
        catalog = playgamaSample.map((entry) =>
          entry.id === '98051' ? { ...entry, title: playgamaTitle } : entry,
        );
        gamepixItems = gamepixSample.map((item) =>
          item.namespace === 'backgammon-classic' ? { ...item, title: gamepixTitle } : item,
        );
        await syncFeed('Playgama');
        await syncFeed('GamePix');

        expect(await gamepixBackgammon()).toMatchObject({ status: 'active', hiddenReason: null });
      },
    );

    it('gives an earlier reason before duplicate', async () => {
      gamepixItems = gamepixSample.map((item) =>
        item.namespace === 'backgammon-classic' ? { ...item, quality_score: 0.1 } : item,
      );
      await syncFeed('Playgama');
      await syncFeed('GamePix');

      expect(await gamepixBackgammon()).toMatchObject({
        status: 'hidden',
        hiddenReason: 'lowQuality',
      });
    });

    it.each([
      { status: 'hidden', hiddenReason: 'removedFromFeed' },
      { status: 'hidden', hiddenReason: 'notFamilySafe' },
      { status: 'hidden', hiddenReason: 'manual' },
      { status: 'broken', hiddenReason: null },
    ] as const)(
      'brings the GamePix copy back while the Playgama copy is $status $hiddenReason, and hides it again once that is active',
      async (playgamaState) => {
        await syncFeed('Playgama');
        await syncFeed('GamePix');
        const purgesBefore = (await cachePurgePayloads()).length;

        await prisma.game.update({
          where: { id: (await playgamaBackgammon()).id },
          data: playgamaState,
        });
        await syncFeed('GamePix');

        expect(await gamepixBackgammon()).toMatchObject({ status: 'active', hiddenReason: null });
        expect((await cachePurgePayloads()).slice(purgesBefore)).toEqual([
          { version: 1, gameSlugs: ['backgammon-2'] },
        ]);

        await prisma.game.update({
          where: { id: (await playgamaBackgammon()).id },
          data: { status: 'active', hiddenReason: null },
        });
        await syncFeed('GamePix');

        expect(await gamepixBackgammon()).toMatchObject({
          status: 'hidden',
          hiddenReason: 'duplicate',
        });
        expect((await cachePurgePayloads()).slice(purgesBefore)).toEqual([
          { version: 1, gameSlugs: ['backgammon-2'] },
          { version: 1, gameSlugs: ['backgammon-2'] },
        ]);
      },
    );

    it('never hides a Playgama Game as duplicate, even when the GamePix copy came first', async () => {
      await syncFeed('GamePix');
      await syncFeed('Playgama');
      await syncFeed('Playgama');

      expect(await gamepixBackgammon()).toMatchObject({ slug: 'backgammon', status: 'active' });
      expect(
        await prisma.game.count({
          where: { feed: { name: 'Playgama' }, hiddenReason: 'duplicate' },
        }),
      ).toBe(0);
      expect(await playgamaBackgammon()).toMatchObject({
        slug: 'backgammon-2',
        status: 'active',
        hiddenReason: null,
      });
    });
    async function gamepixCategories(): Promise<[string, string[]][]> {
      const games = await prisma.game.findMany({
        where: { feed: { name: 'GamePix' } },
        orderBy: { slug: 'asc' },
        select: { slug: true, categories: { select: { category: { select: { slug: true } } } } },
      });
      return games.map((game) => [game.slug, game.categories.map((link) => link.category.slug)]);
    }

    it('links each sample Game to the Category its GamePix category maps to, leaving unmapped ones without one', async () => {
      await syncFeed('GamePix');

      expect(await gamepixCategories()).toEqual([
        ['backgammon', ['board-card']],
        ['box-stacker', ['arcade']],
        ['cupcake-corner', ['cooking']],
        ['jelly-jump', ['arcade']],
        ['marble-garden', ['puzzle']],
        ['midnight-manor', []],
        ['paper-plane-drift', []],
        ['penalty-heroes', ['sports']],
        ['pixel-pirates-run', ['arcade']],
        ['rocket-rally', ['racing-driving']],
        ['skibidi-tower-jump', ['arcade']],
        ['tower-of-tiles', ['puzzle']],
      ]);
      expect(
        await prisma.game.findUniqueOrThrow({ where: { slug: 'paper-plane-drift' } }),
      ).toMatchObject({ status: 'active' });
    });

    it('relinks a GamePix Game whose category changes and names it in the cache-purge, and relinks nothing on an unchanged download', async () => {
      await syncFeed('GamePix');
      await syncFeed('GamePix');
      expect(await cachePurgePayloads()).toHaveLength(1);

      gamepixItems = gamepixSample.map((item) =>
        item.namespace === 'rocket-rally' ? { ...item, category: 'sports' } : item,
      );
      await syncFeed('GamePix');

      expect(await categoriesOf('40102')).toEqual(['sports']);
      expect((await cachePurgePayloads())[1]).toEqual({ version: 1, gameSlugs: ['rocket-rally'] });
      expect(
        await prisma.feedSyncRun.findFirstOrThrow({ orderBy: { startedAt: 'desc' } }),
      ).toMatchObject({ status: 'ok', added: 0, updated: 1, uncategorised: 2 });
    });

    it("clears a GamePix Game's Thumbnail copy key when its banner or icon changes, and keeps the rest", async () => {
      await syncFeed('GamePix');
      await keyEveryGame();

      gamepixItems = gamepixSample.map((item) => {
        if (item.namespace === 'marble-garden') {
          return { ...item, banner_image: `${item.banner_image}?v=2` };
        }
        if (item.namespace === 'rocket-rally') {
          return { ...item, image: `${item.image}?v=2` };
        }
        return item;
      });
      await syncFeed('GamePix');

      const keys = await thumbnailKeys('GamePix');
      const changed: Record<string, Partial<(typeof keys)[number]>> = {
        '40101': { thumbnailKey: null },
        '40102': { squareThumbnailKey: null },
      };
      expect(keys).toEqual(
        keys.map(({ feedGameId }) => ({
          feedGameId,
          thumbnailKey: 'thumbnails/v1/old/wide',
          squareThumbnailKey: 'thumbnails/v1/old/square',
          ...changed[feedGameId],
        })),
      );
      expect(keys.length).toBeGreaterThan(2);
    });

    it('keeps a GamePix Game with no quality score active', async () => {
      gamepixItems = gamepixSample.map((item) =>
        item.namespace === 'box-stacker' ? { ...item, quality_score: undefined } : item,
      );

      await syncFeed('GamePix');

      expect(await prisma.game.findUniqueOrThrow({ where: { slug: 'box-stacker' } })).toMatchObject(
        { status: 'active', hiddenReason: null },
      );
    });

    it('recomputes low-quality on every run as a score crosses the quality floor', async () => {
      const scored = (score: number) =>
        gamepixSample.map((item) =>
          item.namespace === 'rocket-rally' ? { ...item, quality_score: score } : item,
        );
      const rocketRally = () => prisma.game.findUniqueOrThrow({ where: { slug: 'rocket-rally' } });

      gamepixItems = scored(gamepixQualityFloor - 0.01);
      await syncFeed('GamePix');
      expect(await rocketRally()).toMatchObject({ status: 'hidden', hiddenReason: 'lowQuality' });

      gamepixItems = scored(gamepixQualityFloor);
      await syncFeed('GamePix');
      expect(await rocketRally()).toMatchObject({ status: 'active', hiddenReason: null });

      gamepixItems = scored(gamepixQualityFloor - 0.01);
      await syncFeed('GamePix');
      expect(await rocketRally()).toMatchObject({ status: 'hidden', hiddenReason: 'lowQuality' });
    });

    it('never overrides a manual hide with low-quality, and gives way to removed-from-feed', async () => {
      await syncFeed('GamePix');
      await prisma.game.update({
        where: { slug: 'rocket-rally' },
        data: { status: 'hidden', hiddenReason: 'manual' },
      });

      gamepixItems = gamepixSample
        .filter((item) => item.namespace !== 'box-stacker')
        .map((item) =>
          item.namespace === 'rocket-rally' ? { ...item, quality_score: 0.1 } : item,
        );
      await syncFeed('GamePix');

      expect(
        await prisma.game.findUniqueOrThrow({ where: { slug: 'rocket-rally' } }),
      ).toMatchObject({ status: 'hidden', hiddenReason: 'manual' });
      expect(await prisma.game.findUniqueOrThrow({ where: { slug: 'box-stacker' } })).toMatchObject(
        { status: 'hidden', hiddenReason: 'removedFromFeed' },
      );
    });

    it('applies no Playgama hand list to a GamePix Game with the same id', async () => {
      const [hiddenAsBrandId] = handLists.Playgama.hiddenAsBrandIds;
      const [allowlistId] = handLists.Playgama.allowlistIds;
      gamepixItems = gamepixSample.map((item) => {
        if (item.namespace === 'rocket-rally') {
          return { ...item, id: hiddenAsBrandId };
        }
        return item.namespace === 'midnight-manor' ? { ...item, id: allowlistId } : item;
      });

      await syncFeed('GamePix');

      expect(
        await prisma.game.findUniqueOrThrow({ where: { slug: 'rocket-rally' } }),
      ).toMatchObject({ feedGameId: hiddenAsBrandId, status: 'active', hiddenReason: null });
      expect(
        await prisma.game.findUniqueOrThrow({ where: { slug: 'midnight-manor' } }),
      ).toMatchObject({ feedGameId: allowlistId, status: 'hidden', hiddenReason: 'notFamilySafe' });
    });

    it('moves every GamePix embed URL to a changed sid on the next run', async () => {
      await syncFeed('GamePix');
      await startGamepixWorker('test-sid-new');

      await syncFeed('GamePix');

      const games = await gamepixGames();
      expect(games).toHaveLength(12);
      for (const game of games) {
        expect(new URL(game.embedUrl).searchParams.get('sid')).toBe('test-sid-new');
      }
      expect(
        await prisma.feedSyncRun.findFirstOrThrow({ orderBy: { startedAt: 'desc' } }),
      ).toMatchObject({ status: 'ok', added: 0, updated: 12 });
    });

    it('hides a GamePix Game missing from the download as removed-from-feed and brings it back', async () => {
      await syncFeed('GamePix');

      gamepixItems = gamepixSample.filter((item) => item.namespace !== 'rocket-rally');
      await syncFeed('GamePix');
      expect(
        await prisma.game.findUniqueOrThrow({ where: { slug: 'rocket-rally' } }),
      ).toMatchObject({ status: 'hidden', hiddenReason: 'removedFromFeed' });

      gamepixItems = gamepixSample;
      await syncFeed('GamePix');
      expect(
        await prisma.game.findUniqueOrThrow({ where: { slug: 'rocket-rally' } }),
      ).toMatchObject({ status: 'active', hiddenReason: null });
    });

    it('changes nothing and records a failed GamePix run under 80% of the last ok run, leaving Playgama alone', async () => {
      await syncFeed('Playgama');
      await syncFeed('GamePix');
      const before = await prisma.game.findMany({ orderBy: { id: 'asc' } });
      const playgamaRunsBefore = await prisma.feedSyncRun.findMany({
        where: { feed: { name: 'Playgama' } },
      });

      gamepixItems = gamepixSample.slice(0, 6);
      await syncFeed('GamePix');

      expect(await prisma.game.findMany({ orderBy: { id: 'asc' } })).toEqual(before);
      expect(await prisma.feedSyncRun.findMany({ where: { feed: { name: 'Playgama' } } })).toEqual(
        playgamaRunsBefore,
      );
      expect(
        await prisma.feedSyncRun.findFirstOrThrow({
          where: { feed: { name: 'GamePix' } },
          orderBy: { startedAt: 'desc' },
        }),
      ).toMatchObject({ status: 'failed', entries: 6, added: 0, updated: 0 });
    });

    it('skips a GamePix item whose URL passes the URL check but cannot be parsed and syncs the rest', async () => {
      gamepixItems = gamepixSample.map((item) =>
        item.namespace === 'marble-garden'
          ? { ...item, url: 'https://play.gamepix\ufffd.com/marble-garden/embed' }
          : item,
      );

      await syncFeed('GamePix');

      const slugs = (await gamepixGames()).map(({ slug }) => slug);
      expect(slugs).not.toContain('marble-garden');
      expect(slugs).toContain('rocket-rally');
      expect(await prisma.feedSyncRun.findMany()).toEqual([
        expect.objectContaining({ status: 'ok', entries: 11, failed: 2 }),
      ]);
    });

    it('schedules a GamePix feed-sync at 03:30 UTC beside Playgama, and drops it without GAMEPIX_SID', async () => {
      const schedules = async () =>
        (await feedSyncQueue.getJobSchedulers())
          .map((scheduler) => [scheduler.template?.data?.feedName, scheduler.pattern])
          .sort();
      expect(await schedules()).toEqual([
        ['GamePix', '30 3 * * *'],
        ['Playgama', '0 3 * * *'],
      ]);

      const stdout = vi.spyOn(process.stdout, 'write');
      try {
        await startWorker();
        expect(stdout.mock.calls.map(([chunk]) => String(chunk)).join('')).toContain(
          'The GamePix Feed is off because GAMEPIX_SID is not set',
        );
      } finally {
        stdout.mockRestore();
      }
      expect(await schedules()).toEqual([['Playgama', '0 3 * * *']]);
    });
  });

  describe('Playgama Feed switched off', () => {
    afterAll(async () => {
      await startWorker();
    });

    it.each(['', 'off'])(
      'with PLAYGAMA_FEED=%j drops its schedule, queues, downloads and writes nothing, and says so once',
      async (playgamaFeed) => {
        await startWorker();
        expect(await feedSyncQueue.getJobSchedulers()).toHaveLength(1);
        const downloadsBefore = playgamaDownloads;
        const offReason = 'The Playgama Feed is off because PLAYGAMA_FEED is not on';

        const stdout = vi.spyOn(process.stdout, 'write');
        try {
          await startWorker({ PLAYGAMA_FEED: playgamaFeed });
          const offLines = stdout.mock.calls
            .map(([chunk]) => String(chunk))
            .filter((line) => line.includes(offReason));
          expect(offLines).toHaveLength(1);
        } finally {
          stdout.mockRestore();
        }
        expect(await feedSyncQueue.getJobSchedulers()).toEqual([]);

        const messages: string[] = [];
        await queueJob(
          'feed-sync',
          loadEnv({
            DATABASE_URL: postgres.getConnectionUri(),
            REDIS_URL: redis.getConnectionUrl(),
            PLAYGAMA_FEED: playgamaFeed,
          }),
          jobQueue,
          { log: (message) => messages.push(message) },
        );
        expect(messages).toEqual(['No Feed is on, so no feed-sync job is queued']);

        expect(await deadLetterOf('feed-sync', { version: 1, feedName: 'Playgama' })).toMatchObject(
          { lastError: 'No source for Feed "Playgama"' },
        );
        expect(playgamaDownloads).toBe(downloadsBefore);
        expect(await prisma.feed.count()).toBe(0);
        expect(await prisma.game.count()).toBe(0);
      },
      20_000,
    );
  });

  describe('GameDistribution Feed', () => {
    const siteUrl = 'https://www.example.com';
    let listServer: Server;
    let gamedistributionFeedUrl: string;
    let gamepixFeedUrl: string;
    let gamedistributionEntries: unknown[];

    const md5 = (byte: number) => byte.toString(16).repeat(16);

    const gamedistributionSlugs = [
      'arena-clash',
      'backgammon',
      'block-craft-builder',
      'clay-studio',
      'comet-catcher',
      'fruit-merge',
      'haunted-hallway',
      'hopping-hamster',
      'lantern-lagoon',
      'pocket-golf',
      'puzzle-duel',
      'rocket-rally',
      'turbo-lanes',
    ];

    function startGamedistributionWorker(extraEnv: Record<string, string> = {}): Promise<void> {
      return startWorker({
        GAMEDISTRIBUTION_FEED: 'on',
        SITE_URL: siteUrl,
        GAMEDISTRIBUTION_FEED_URL: gamedistributionFeedUrl,
        GAMEPIX_SID: 'test-sid',
        GAMEPIX_FEED_URL: gamepixFeedUrl,
        ...extraEnv,
      });
    }

    async function gamedistributionGames() {
      return prisma.game.findMany({
        where: { feed: { name: 'GameDistribution' } },
        orderBy: { slug: 'asc' },
      });
    }

    const gameOf = (byte: number) =>
      prisma.game.findFirstOrThrow({ where: { feedGameId: md5(byte) } });

    const withEntry = (byte: number, change: (entry: Record<string, unknown>) => unknown) =>
      gamedistributionSample.map((entry) => (entry.Md5 === md5(byte) ? change(entry) : entry));

    beforeAll(async () => {
      const pageSize = 5;
      listServer = createServer((request, response) => {
        const url = new URL(request.url ?? '/', `http://${request.headers.host ?? ''}`);
        response.writeHead(200, { 'content-type': 'application/json' });
        if (url.pathname === '/v2/json') {
          response.end(JSON.stringify({ items: gamepixSample, next_url: null }));
          return;
        }
        const page = Number(url.searchParams.get('page'));
        response.end(
          JSON.stringify(gamedistributionEntries.slice((page - 1) * pageSize, page * pageSize)),
        );
      });
      await new Promise<void>((resolve) => listServer.listen(0, '127.0.0.1', resolve));
      const origin = `http://127.0.0.1:${(listServer.address() as AddressInfo).port}`;
      gamedistributionFeedUrl = `${origin}/api/v2.0/rss/All/`;
      gamepixFeedUrl = `${origin}/v2/json`;
    });

    beforeEach(async () => {
      gamedistributionEntries = gamedistributionSample;
      await startGamedistributionWorker();
    });

    afterAll(async () => {
      await startWorker();
      await new Promise((resolve) => listServer.close(resolve));
    });

    it('adds the valid sample Games with their GameDistribution columns and counts the entry without an Md5 as failed', async () => {
      await syncFeed('GameDistribution');

      const games = await gamedistributionGames();
      expect(games.map((game) => game.slug)).toEqual(gamedistributionSlugs);
      expect(games.find((game) => game.slug === 'lantern-lagoon')).toMatchObject({
        feedGameId: md5(0xa1),
        title: 'Lantern Lagoon',
        description: 'Lantern Lagoon is a made-up sample Game for tests.',
        howToPlay: 'Tap the lanterns to light the lagoon.',
        orientation: 'landscape',
        playsOnPhone: true,
        playsOnPc: true,
        hasInGamePurchases: false,
        sameScreenTwoPlayer: false,
        embedUrl: `https://html5.gamedistribution.com/${md5(0xa1)}/?gd_sdk_referrer_url=https%3A%2F%2Fwww.example.com%2Fgame%2Flantern-lagoon`,
        thumbnailUrl: `https://img.gamedistribution.com/${md5(0xa1)}-1280x720.jpeg`,
        squareThumbnailUrl: `https://img.gamedistribution.com/${md5(0xa1)}-512x512.jpeg`,
        status: 'active',
        hiddenReason: null,
      });
      expect(games.find((game) => game.slug === 'hopping-hamster')).toMatchObject({
        orientation: 'portrait',
        playsOnPhone: true,
      });
      expect(games.find((game) => game.slug === 'turbo-lanes')).toMatchObject({
        orientation: null,
        playsOnPhone: false,
        playsOnPc: true,
      });
      expect(games.find((game) => game.slug === 'clay-studio')).toMatchObject({
        orientation: 'portrait',
      });
      expect(await prisma.feedSyncRun.findMany({ include: { feed: true } })).toEqual([
        expect.objectContaining({
          feed: expect.objectContaining({ name: 'GameDistribution' }),
          status: 'ok',
          entries: 13,
          failed: 1,
          added: 13,
          uncategorised: 2,
          warning: null,
        }),
      ]);
    });

    it('ranks the upright tap Game first and a phone Game of the default 800x600 size last', async () => {
      gamedistributionEntries = withEntry(0xa1, (entry) => ({
        ...entry,
        Width: 800,
        Height: 600,
      }));

      await syncFeed('GameDistribution');

      expect(await swipeRanks()).toEqual({ [md5(0xa1)]: 5, [md5(0xa2)]: 1 });
    });

    it('points every embed URL at our exact Game page in gd_sdk_referrer_url', async () => {
      await syncFeed('GameDistribution');

      const games = await gamedistributionGames();
      expect(games).toHaveLength(13);
      for (const game of games) {
        const embedUrl = new URL(game.embedUrl);
        expect(embedUrl.searchParams.get('gd_sdk_referrer_url')).toBe(
          `${siteUrl}/game/${game.slug}`,
        );
        expect(`${embedUrl.origin}${embedUrl.pathname}`).toBe(
          gamedistributionSample.find((entry) => entry.Md5 === game.feedGameId)?.Url,
        );
      }
    });

    it('changes nothing and hides nothing when the same download is synced a second time', async () => {
      await syncFeed('GameDistribution');
      const before = await gamedistributionGames();

      await syncFeed('GameDistribution');

      expect(await gamedistributionGames()).toEqual(before);
      expect(before.filter((game) => game.status === 'active')).toHaveLength(7);
      expect(await prisma.game.count({ where: { hiddenReason: 'removedFromFeed' } })).toBe(0);
      expect(await cachePurgePayloads()).toHaveLength(1);
      expect(
        await prisma.feedSyncRun.findFirstOrThrow({ orderBy: { startedAt: 'desc' } }),
      ).toMatchObject({ status: 'ok', entries: 13, failed: 1, added: 0, updated: 0 });
    });

    it('hides the brand, not Family-safe, off-host and low-quality sample Games with their reason', async () => {
      await syncFeed('GameDistribution');

      const hidden = (await gamedistributionGames())
        .filter((game) => game.status === 'hidden')
        .map((game) => [game.slug, game.hiddenReason]);
      expect(hidden).toEqual([
        ['arena-clash', 'notFamilySafe'],
        ['block-craft-builder', 'brand'],
        ['comet-catcher', 'lowQuality'],
        ['fruit-merge', 'lowQuality'],
        ['haunted-hallway', 'notFamilySafe'],
        ['pocket-golf', 'unsupportedHost'],
      ]);
    });

    it.each([
      ['a brand word in the title', { Title: 'Tetris Lagoon' }, 'brand'],
      ['a not Family-safe word in the title', { Title: 'Casino Lagoon' }, 'notFamilySafe'],
      ['a not Family-safe Category', { Category: ['Gambling'] }, 'notFamilySafe'],
      ['a Status other than 1 or 2', { Status: 14 }, 'lowQuality'],
      [
        'only the old wide art',
        { Asset: [`https://img.gamedistribution.com/${'a1'.repeat(16)}-1280x550.jpeg`] },
        'lowQuality',
      ],
    ])('hides a Game with %s', async (_, change, reason) => {
      gamedistributionEntries = withEntry(0xa1, (entry) => ({ ...entry, ...change }));

      await syncFeed('GameDistribution');

      expect(await gameOf(0xa1)).toMatchObject({ status: 'hidden', hiddenReason: reason });
    });

    it('skips an entry whose URL passes the URL check but cannot be parsed and syncs the rest', async () => {
      gamedistributionEntries = withEntry(0xa1, (entry) => ({
        ...entry,
        Url: `https://html5.gamedistribution\ufffd.com/${md5(0xa1)}/`,
      }));

      await syncFeed('GameDistribution');

      const ids = (await gamedistributionGames()).map(({ feedGameId }) => feedGameId);
      expect(ids).not.toContain(md5(0xa1));
      expect(ids).toContain(md5(0xa2));
      expect(await prisma.feedSyncRun.findMany()).toEqual([
        expect.objectContaining({ status: 'ok' }),
      ]);
    });

    it('gives brand before not-family-safe before unsupported-host before low-quality', async () => {
      gamedistributionEntries = withEntry(0xa1, (entry) => ({
        ...entry,
        Tag: ['tetris', 'horror'],
        Url: `https://games.example-arcade.com/${md5(0xa1)}/`,
        Status: 9,
      }));
      await syncFeed('GameDistribution');
      expect(await gameOf(0xa1)).toMatchObject({ hiddenReason: 'brand' });

      gamedistributionEntries = withEntry(0xa1, (entry) => ({
        ...entry,
        Tag: ['horror', 'No Blood'],
        Url: `https://games.example-arcade.com/${md5(0xa1)}/`,
        Status: 9,
      }));
      await syncFeed('GameDistribution');
      expect(await gameOf(0xa1)).toMatchObject({ hiddenReason: 'notFamilySafe' });

      gamedistributionEntries = withEntry(0xa1, (entry) => ({
        ...entry,
        Url: `https://games.example-arcade.com/${md5(0xa1)}/`,
        Status: 9,
      }));
      await syncFeed('GameDistribution');
      expect(await gameOf(0xa1)).toMatchObject({ hiddenReason: 'unsupportedHost' });
    });

    it('keeps Status 1 and the No Blood label active, and never reads the No Blood label as blood', async () => {
      await syncFeed('GameDistribution');

      expect(await gameOf(0xa5)).toMatchObject({ status: 'active', hiddenReason: null });
      expect(await gameOf(0xa1)).toMatchObject({ status: 'active', hiddenReason: null });
    });

    it('hides the GameDistribution copies of a Playgama and a GamePix Game as duplicate under their own slugs', async () => {
      await syncFeed('Playgama');
      await syncFeed('GamePix');
      await syncFeed('GameDistribution');

      expect(await gameOf(0xac)).toMatchObject({
        slug: 'backgammon-3',
        status: 'hidden',
        hiddenReason: 'duplicate',
      });
      expect(await gameOf(0xad)).toMatchObject({
        slug: 'rocket-rally-2',
        status: 'hidden',
        hiddenReason: 'duplicate',
      });
      expect(
        await prisma.game.findMany({
          where: { slug: { in: ['backgammon', 'backgammon-2', 'rocket-rally'] } },
          orderBy: { slug: 'asc' },
          select: {
            slug: true,
            status: true,
            hiddenReason: true,
            feed: { select: { name: true } },
          },
        }),
      ).toEqual([
        { slug: 'backgammon', status: 'active', hiddenReason: null, feed: { name: 'Playgama' } },
        {
          slug: 'backgammon-2',
          status: 'hidden',
          hiddenReason: 'duplicate',
          feed: { name: 'GamePix' },
        },
        { slug: 'rocket-rally', status: 'active', hiddenReason: null, feed: { name: 'GamePix' } },
      ]);
    });

    it('never hides a Playgama or GamePix Game as duplicate of a GameDistribution Game', async () => {
      await syncFeed('GameDistribution');
      await syncFeed('GamePix');
      await syncFeed('Playgama');

      expect(
        await prisma.game.count({
          where: { feed: { name: { in: ['Playgama', 'GamePix'] } }, hiddenReason: 'duplicate' },
        }),
      ).toBe(0);
      expect(await gameOf(0xad)).toMatchObject({ status: 'active', hiddenReason: null });
    });

    it('leaves the Playgama Games and runs untouched', async () => {
      await syncFeed('Playgama');
      const games = await prisma.game.findMany({ orderBy: { id: 'asc' } });
      const runs = await prisma.feedSyncRun.findMany({ orderBy: { startedAt: 'asc' } });

      await syncFeed('GameDistribution');

      expect(
        await prisma.game.findMany({
          where: { feed: { name: 'Playgama' } },
          orderBy: { id: 'asc' },
        }),
      ).toEqual(games);
      expect(
        await prisma.feedSyncRun.findMany({
          where: { feed: { name: 'Playgama' } },
          orderBy: { startedAt: 'asc' },
        }),
      ).toEqual(runs);
    });

    async function gamedistributionLinks() {
      const games = await prisma.game.findMany({
        where: { feed: { name: 'GameDistribution' } },
        orderBy: { slug: 'asc' },
        select: {
          slug: true,
          categories: { select: { category: { select: { slug: true } } } },
          tags: { select: { tag: { select: { slug: true } } } },
        },
      });
      return games.map((game) => [
        game.slug,
        game.categories.map((link) => link.category.slug).sort(),
        game.tags.map((link) => link.tag.slug).sort(),
      ]);
    }

    it('links each Game to the Categories its GameDistribution categories map to and makes Tags without the rating labels', async () => {
      await syncFeed('GameDistribution');

      expect(await gamedistributionLinks()).toEqual([
        ['arena-clash', ['action'], ['fighting']],
        ['backgammon', ['board-card'], ['puzzle']],
        ['block-craft-builder', ['puzzle'], []],
        ['clay-studio', [], ['drawing']],
        ['comet-catcher', [], ['puzzle']],
        ['fruit-merge', ['puzzle'], ['puzzle']],
        ['haunted-hallway', ['adventure'], ['horror']],
        ['hopping-hamster', ['arcade'], ['clicker']],
        ['lantern-lagoon', ['puzzle'], ['jigsaw']],
        ['pocket-golf', ['sports'], ['puzzle']],
        ['puzzle-duel', ['2-player-multiplayer', 'board-card'], ['2players']],
        ['rocket-rally', ['racing-driving'], ['puzzle']],
        ['turbo-lanes', ['racing-driving'], ['car']],
      ]);
      expect(
        await prisma.tag.count({
          where: { slug: { in: ['no-blood', 'kids-friendly', 'no-cruelty'] } },
        }),
      ).toBe(0);
    });

    it('suggests only the phone, upright, tap-only GameDistribution Game for the swipe feed', async () => {
      await syncFeed('GameDistribution');

      expect(await swipeSuggested()).toEqual([md5(0xa2)]);
    });

    it('hides a Game missing from the download as removed-from-feed and brings it back', async () => {
      await syncFeed('GameDistribution');

      gamedistributionEntries = gamedistributionSample.filter((entry) => entry.Md5 !== md5(0xa1));
      await syncFeed('GameDistribution');
      expect(await gameOf(0xa1)).toMatchObject({
        status: 'hidden',
        hiddenReason: 'removedFromFeed',
      });

      gamedistributionEntries = gamedistributionSample;
      await syncFeed('GameDistribution');
      expect(await gameOf(0xa1)).toMatchObject({ status: 'active', hiddenReason: null });
      expect(await prisma.game.count({ where: { hiddenReason: 'removedFromFeed' } })).toBe(0);
    });

    it('changes nothing and records a failed run when under 80% of the last ok run is valid', async () => {
      await syncFeed('GameDistribution');
      const before = await prisma.game.findMany({ orderBy: { id: 'asc' } });

      gamedistributionEntries = gamedistributionSample.slice(0, 6);
      await syncFeed('GameDistribution');

      expect(await prisma.game.findMany({ orderBy: { id: 'asc' } })).toEqual(before);
      expect(
        await prisma.feedSyncRun.findFirstOrThrow({ orderBy: { startedAt: 'desc' } }),
      ).toMatchObject({ status: 'failed', entries: 6, added: 0, updated: 0 });
    });

    it('records a failed run and changes nothing on an empty download', async () => {
      gamedistributionEntries = [];

      await syncFeed('GameDistribution');

      expect(await prisma.game.count()).toBe(0);
      expect(await prisma.feedSyncRun.findFirstOrThrow()).toMatchObject({
        status: 'failed',
        entries: 0,
      });
    });

    it('moves every embed URL to a changed SITE_URL on the next run, keeping the slugs', async () => {
      await syncFeed('GameDistribution');
      const slugs = (await gamedistributionGames()).map((game) => game.slug);

      await startGamedistributionWorker({ SITE_URL: 'https://play.example.org' });
      await syncFeed('GameDistribution');

      const games = await gamedistributionGames();
      expect(games.map((game) => game.slug)).toEqual(slugs);
      for (const game of games) {
        expect(new URL(game.embedUrl).searchParams.get('gd_sdk_referrer_url')).toBe(
          `https://play.example.org/game/${game.slug}`,
        );
      }
      expect(
        await prisma.feedSyncRun.findFirstOrThrow({ orderBy: { startedAt: 'desc' } }),
      ).toMatchObject({ status: 'ok', added: 0, updated: 13 });
    });

    it('never probes a GameDistribution page in the health check queued after its sync', async () => {
      await syncFeed('GameDistribution');

      await vi.waitFor(
        async () =>
          expect(await healthCheckQueue.getJobCountByTypes('waiting', 'active', 'delayed')).toBe(0),
        { timeout: 20_000, interval: 100 },
      );
      expect(await healthCheckQueue.getCompleted()).toEqual([
        expect.objectContaining({ data: { version: 1, feedName: 'GameDistribution' } }),
      ]);
      expect(await prisma.healthCheckRun.count()).toBe(0);
      expect(await prisma.gameHealthCheck.count()).toBe(0);
    });

    it('schedules a GameDistribution feed-sync at 04:00 UTC after the other Feeds', async () => {
      const schedules = (await feedSyncQueue.getJobSchedulers())
        .map((scheduler) => [scheduler.template?.data?.feedName, scheduler.pattern])
        .sort();

      expect(schedules).toEqual([
        ['GameDistribution', '0 4 * * *'],
        ['GamePix', '30 3 * * *'],
        ['Playgama', '0 3 * * *'],
      ]);
    });

    it.each<Record<string, string>>([
      {},
      { GAMEDISTRIBUTION_FEED: '' },
      { GAMEDISTRIBUTION_FEED: 'off' },
    ])(
      'with %j schedules, queues and writes nothing for GameDistribution and says so once',
      async (offEnv) => {
        const env = {
          SITE_URL: siteUrl,
          GAMEDISTRIBUTION_FEED_URL: gamedistributionFeedUrl,
          ...offEnv,
        };
        const stdout = vi.spyOn(process.stdout, 'write');
        try {
          await startWorker(env);
          const offLines = stdout.mock.calls
            .map(([chunk]) => String(chunk))
            .filter((line) =>
              line.includes(
                'The GameDistribution Feed is off because GAMEDISTRIBUTION_FEED is not on',
              ),
            );
          expect(offLines).toHaveLength(1);
        } finally {
          stdout.mockRestore();
        }
        expect(
          (await feedSyncQueue.getJobSchedulers()).map(
            (scheduler) => scheduler.template?.data?.feedName,
          ),
        ).toEqual(['Playgama']);

        const queued: string[] = [];
        await queueJob(
          'feed-sync',
          loadEnv({
            DATABASE_URL: postgres.getConnectionUri(),
            REDIS_URL: redis.getConnectionUrl(),
            PLAYGAMA_FEED: 'on',
            ...env,
          }),
          jobQueue,
          {
            log: (message) => queued.push(message),
          },
        );
        expect(queued).toEqual([expect.stringContaining('for the Playgama Feed')]);
        await vi.waitFor(
          async () => expect(await feedSyncQueue.getJobCountByTypes('waiting', 'active')).toBe(0),
          { timeout: 10_000, interval: 100 },
        );

        expect(await prisma.feed.count({ where: { name: 'GameDistribution' } })).toBe(0);
        expect(
          await prisma.game.count({ where: { embedUrl: { contains: 'gamedistribution.com' } } }),
        ).toBe(0);
      },
    );
  });
});
