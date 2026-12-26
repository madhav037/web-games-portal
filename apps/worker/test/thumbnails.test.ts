import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { INestApplicationContext } from '@nestjs/common';
import { PostgreSqlContainer, type StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import { RedisContainer, type StartedRedisContainer } from '@testcontainers/redis';
import {
  applyMigrations,
  createPrismaClient,
  type PrismaClient,
  thumbnailFiles,
  thumbnailKey,
} from '@wgp/db';
import { BullMqJobQueue } from '@wgp/jobs';
import { captureLogs } from '@wgp/observability/testing';
import { Job, Queue, QueueEvents } from 'bullmq';
import sharp from 'sharp';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { type FakeS3, startFakeS3 } from '../../../infra/ci/fake-s3.mjs';
import { loadEnv, thumbnailStorageSettings } from '../src/common/env.js';
import { queueJob } from '../src/queue-job.js';
import {
  copyThumbnails as copyThumbnailsOf,
  imageOriginOverride,
} from '../src/thumbnails/copy-thumbnails.js';
import { S3ObjectStorage } from '../src/thumbnails/object-storage.js';
import { createWorker } from '../src/worker.js';

const bucket = 'thumbnails';
const immutable = 'public, max-age=31536000, immutable';

describe('thumbnails job', () => {
  let postgres: StartedPostgreSqlContainer;
  let redis: StartedRedisContainer;
  let fakeS3: FakeS3;
  let worker: INestApplicationContext;
  let jobQueue: BullMqJobQueue;
  let prisma: PrismaClient;
  let queues: Record<'thumbnails' | 'feed-sync' | 'cache-purge', Queue>;
  let thumbnailsEvents: QueueEvents;
  let feedSyncEvents: QueueEvents;
  let catalog: unknown[];
  let downloadError: Error | undefined;
  let png: Buffer;

  const tooBig = Buffer.alloc(10 * 1024 * 1024 + 1);
  let onImageRequest: ((path: string) => Promise<void>) | undefined;

  const images = createServer((request, response) => {
    const path = request.url ?? '/';
    response.on('error', () => undefined);
    void (onImageRequest?.(path) ?? Promise.resolve()).then(() => {
      if (path.includes('/missing/')) {
        response.writeHead(404).end();
      } else if (path.includes('/page/')) {
        response.writeHead(200, { 'content-type': 'text/html' }).end('<html></html>');
      } else if (path.includes('/huge-declared/')) {
        response.writeHead(200, { 'content-type': 'image/png' }).end(tooBig);
      } else if (path.includes('/huge-streamed/')) {
        response.writeHead(200, { 'content-type': 'image/png' });
        response.write(tooBig.subarray(0, 1024));
        response.end(tooBig.subarray(1024));
      } else if (path.includes('/loop/')) {
        response.writeHead(302, { location: path }).end();
      } else if (path.includes('/hop-')) {
        const hop = Number(/\/hop-(\d+)\//.exec(path)?.[1]);
        response
          .writeHead(302, {
            location:
              hop > 1 ? path.replace(`/hop-${hop}/`, `/hop-${hop - 1}/`) : '/p-img/landed/big.png',
          })
          .end();
      } else if (!path.includes('/slow/')) {
        response.writeHead(200, { 'content-type': 'image/png' }).end(png);
      }
    });
  });

  function imagesOrigin(): string {
    return `http://127.0.0.1:${(images.address() as AddressInfo).port}`;
  }

  function workerEnv(storage: boolean, extraEnv: Record<string, string> = {}) {
    return loadEnv({
      DATABASE_URL: postgres.getConnectionUri(),
      REDIS_URL: redis.getConnectionUrl(),
      PLAYGAMA_FEED: 'on',
      PLAYGAMA_GAME_ORIGIN: imagesOrigin(),
      ...(storage
        ? {
            THUMBNAIL_STORAGE_ENDPOINT: fakeS3.url,
            THUMBNAIL_STORAGE_BUCKET: bucket,
            THUMBNAIL_STORAGE_ACCESS_KEY_ID: 'test-access-key-id',
            THUMBNAIL_STORAGE_SECRET_ACCESS_KEY: 'test-secret-access-key',
          }
        : {}),
      ...extraEnv,
    });
  }

  async function startWorker(
    storage: boolean,
    extraEnv: Record<string, string> = {},
  ): Promise<void> {
    await worker?.close();
    worker = await createWorker(workerEnv(storage, extraEnv), {
      Playgama: async () => {
        if (downloadError) {
          throw downloadError;
        }
        return catalog;
      },
    });
  }

  beforeAll(async () => {
    [postgres, redis, fakeS3, png] = await Promise.all([
      new PostgreSqlContainer('postgres:18-alpine').start(),
      new RedisContainer('redis:8-alpine').start(),
      startFakeS3(),
      sharp({ create: { width: 800, height: 450, channels: 3, background: '#3366cc' } })
        .png()
        .toBuffer(),
      new Promise<void>((resolve) => images.listen(0, '127.0.0.1', resolve)),
    ]);
    const databaseUrl = postgres.getConnectionUri();
    const connection = { url: redis.getConnectionUrl() };
    applyMigrations(databaseUrl);
    await startWorker(true);
    jobQueue = new BullMqJobQueue(connection.url, () => undefined);
    prisma = createPrismaClient(databaseUrl);
    queues = {
      thumbnails: new Queue('thumbnails', { connection }),
      'feed-sync': new Queue('feed-sync', { connection }),
      'cache-purge': new Queue('cache-purge', { connection }),
    };
    thumbnailsEvents = new QueueEvents('thumbnails', { connection });
    feedSyncEvents = new QueueEvents('feed-sync', { connection });
    await Promise.all([thumbnailsEvents.waitUntilReady(), feedSyncEvents.waitUntilReady()]);
  });

  afterAll(async () => {
    await worker?.close();
    await jobQueue?.close();
    await Promise.all(Object.values(queues ?? {}).map((queue) => queue.close()));
    await thumbnailsEvents?.close();
    await feedSyncEvents?.close();
    await prisma?.$disconnect();
    await fakeS3?.stop();
    images.closeAllConnections();
    await new Promise<void>((resolve) => images.close(() => resolve()));
    await Promise.all([postgres?.stop(), redis?.stop()]);
  });

  beforeEach(async () => {
    await prisma.$executeRaw`TRUNCATE chat_reports, chat_messages, room_members, rooms, admin_actions, favorites, play_history, ratings, play_events, game_stats_daily, reports, challenges, game_categories, game_tags, categories, tags, game_health_checks, health_check_runs, feed_sync_runs, games, feeds`;
    await Promise.all(Object.values(queues).map((queue) => queue.obliterate({ force: true })));
    fakeS3.objects.clear();
    fakeS3.writes.length = 0;
    catalog = [];
    downloadError = undefined;
    onImageRequest = undefined;
  });

  afterEach(async () => {
    await vi.waitFor(
      async () => {
        for (const queue of Object.values(queues)) {
          expect(await queue.getJobCountByTypes('waiting', 'active', 'delayed')).toBe(0);
        }
      },
      { timeout: 20_000, interval: 100 },
    );
  });

  const wideArt = (slug: string) => `https://static.playgama.com/p-img/${slug}/big.png?width=448`;
  const squareArt = (slug: string) => `https://static.playgama.com/p-img/${slug}/square.png`;

  async function addGames(
    games: {
      slug: string;
      status?: 'active' | 'hidden' | 'broken';
      art?: string;
      square?: string;
      thumbnailKey?: string;
    }[],
  ): Promise<void> {
    const feed = await prisma.feed.create({ data: { name: 'Playgama' } });
    await prisma.game.createMany({
      data: games.map(
        ({ slug, status = 'active', art = wideArt(slug), square, thumbnailKey }, index) => ({
          feedId: feed.id,
          feedGameId: slug,
          slug,
          title: slug,
          embedUrl: `https://playgama.com/export/game/${slug}`,
          thumbnailUrl: art,
          thumbnailKey,
          squareThumbnailUrl: square,
          status,
          hiddenReason: status === 'hidden' ? 'notFamilySafe' : null,
          publishedAt: new Date(Date.UTC(2026, 11, 1) + index),
        }),
      ),
    });
  }

  async function copyThumbnails(): Promise<void> {
    const jobId = await jobQueue.add('thumbnails', { version: 1, feedName: 'Playgama' });
    const job = await Job.fromId(queues.thumbnails, jobId);
    await job?.waitUntilFinished(thumbnailsEvents, 20_000);
  }

  async function keys(): Promise<Record<string, string | null>> {
    const games = await prisma.game.findMany({ orderBy: { slug: 'asc' } });
    return Object.fromEntries(games.map(({ slug, thumbnailKey }) => [slug, thumbnailKey]));
  }

  async function squareKeys(): Promise<Record<string, string | null>> {
    const games = await prisma.game.findMany({ orderBy: { slug: 'asc' } });
    return Object.fromEntries(
      games.map(({ slug, squareThumbnailKey }) => [slug, squareThumbnailKey]),
    );
  }

  async function payloads(name: keyof typeof queues): Promise<unknown[]> {
    const jobs = await queues[name].getJobs(['waiting', 'active', 'completed', 'failed']);
    return jobs.sort((a, b) => a.timestamp - b.timestamp).map((job): unknown => job.data);
  }

  function storedFiles(key: string): string[] {
    return thumbnailFiles(key).map((file) => `${bucket}/${file}`);
  }

  it("copies every active Game's wide art into storage and keys it, skipping Hidden and broken Games", async () => {
    await addGames([
      { slug: 'alpha' },
      { slug: 'bravo' },
      { slug: 'hidden-one', status: 'hidden' },
      { slug: 'broken-one', status: 'broken' },
    ]);

    const lines = await captureLogs(copyThumbnails);

    const alphaKey = thumbnailKey('alpha', wideArt('alpha'));
    const bravoKey = thumbnailKey('bravo', wideArt('bravo'));
    expect(await keys()).toEqual({
      alpha: alphaKey,
      bravo: bravoKey,
      'broken-one': null,
      'hidden-one': null,
    });
    expect([...fakeS3.objects.keys()].sort()).toEqual(
      [...storedFiles(alphaKey), ...storedFiles(bravoKey)].sort(),
    );
    for (const [path, object] of fakeS3.objects) {
      expect(object).toMatchObject({
        contentType: path.endsWith('.jpg') ? 'image/jpeg' : 'image/webp',
        cacheControl: immutable,
      });
    }
    expect(await payloads('cache-purge')).toEqual([{ version: 1, gameSlugs: ['alpha', 'bravo'] }]);
    expect(lines).toContainEqual(
      expect.objectContaining({
        context: 'Thumbnails',
        feedName: 'Playgama',
        copied: 2,
        skipped: 0,
        failed: 0,
      }),
    );
  });

  it('copies square art as six WebP widths without a share image, and needs only the wide copy when a Game has no square art', async () => {
    await addGames([{ slug: 'alpha', square: squareArt('alpha') }, { slug: 'bravo' }]);

    await copyThumbnails();

    const wideKey = thumbnailKey('alpha', wideArt('alpha'));
    const squareKey = thumbnailKey('alpha', squareArt('alpha'));
    const bravoKey = thumbnailKey('bravo', wideArt('bravo'));
    expect(await keys()).toEqual({ alpha: wideKey, bravo: bravoKey });
    expect(await squareKeys()).toEqual({ alpha: squareKey, bravo: null });
    expect([...fakeS3.objects.keys()].sort()).toEqual(
      [
        ...storedFiles(wideKey),
        ...storedFiles(squareKey).filter((path) => path.endsWith('.webp')),
        ...storedFiles(bravoKey),
      ].sort(),
    );
    for (const [path, object] of fakeS3.objects) {
      expect(object.cacheControl).toBe(immutable);
      if (path.includes(squareKey)) expect(object.contentType).toBe('image/webp');
    }
    expect(await payloads('cache-purge')).toEqual([{ version: 1, gameSlugs: ['alpha', 'bravo'] }]);
  });

  it('copies only the square art of a Game whose wide art is already keyed', async () => {
    const wideKey = thumbnailKey('alpha', wideArt('alpha'));
    await addGames([{ slug: 'alpha', square: squareArt('alpha'), thumbnailKey: wideKey }]);

    const lines = await captureLogs(copyThumbnails);

    const squareKey = thumbnailKey('alpha', squareArt('alpha'));
    expect(await keys()).toEqual({ alpha: wideKey });
    expect(await squareKeys()).toEqual({ alpha: squareKey });
    expect([...fakeS3.objects.keys()].every((path) => path.includes(squareKey))).toBe(true);
    expect(fakeS3.writes).toHaveLength(thumbnailFiles(squareKey).length - 1);
    expect(lines).toContainEqual(
      expect.objectContaining({ context: 'Thumbnails', copied: 1, skipped: 0, failed: 0 }),
    );
  });

  it("writes each Game's largest width last, so a stored w1280 means a complete set", async () => {
    await addGames([{ slug: 'alpha' }, { slug: 'bravo' }]);

    await copyThumbnails();

    for (const slug of ['alpha', 'bravo']) {
      const files = storedFiles(thumbnailKey(slug, wideArt(slug)));
      const written = fakeS3.writes.filter((path) => files.includes(path));
      expect(written.at(-1)).toMatch(/\/w1280\.webp$/);
      expect(written).toHaveLength(files.length);
    }
  });

  it('uploads nothing and queues nothing when run again', async () => {
    await addGames([{ slug: 'alpha', square: squareArt('alpha') }, { slug: 'bravo' }]);
    await copyThumbnails();
    const before = {
      keys: await keys(),
      squareKeys: await squareKeys(),
      writes: fakeS3.writes.length,
    };

    await copyThumbnails();

    expect(await keys()).toEqual(before.keys);
    expect(await squareKeys()).toEqual(before.squareKeys);
    expect(fakeS3.writes).toHaveLength(before.writes);
    expect(await payloads('cache-purge')).toHaveLength(1);
  });

  it('keys a Game whose files are already stored without uploading them again', async () => {
    await addGames([{ slug: 'alpha' }]);
    const key = thumbnailKey('alpha', wideArt('alpha'));
    for (const path of storedFiles(key)) {
      fakeS3.objects.set(path, {
        body: Buffer.from('x'),
        contentType: 'image/webp',
        cacheControl: immutable,
      });
    }

    await copyThumbnails();

    expect(await keys()).toEqual({ alpha: key });
    expect(fakeS3.writes).toEqual([]);
    expect(await payloads('cache-purge')).toEqual([{ version: 1, gameSlugs: ['alpha'] }]);
  });

  it('counts a Game whose art cannot be downloaded as failed and copies the rest', async () => {
    await addGames([
      { slug: 'alpha' },
      { slug: 'gone', art: 'https://static.playgama.com/p-img/missing/big.png' },
    ]);

    const lines = await captureLogs(copyThumbnails);

    expect(await keys()).toEqual({ alpha: thumbnailKey('alpha', wideArt('alpha')), gone: null });
    expect(lines).toContainEqual(
      expect.objectContaining({ context: 'Thumbnails', copied: 1, failed: 1, level: 'warn' }),
    );
  });

  it('names a Game in cache-purge when its wide art is keyed and its square art fails', async () => {
    await addGames([
      { slug: 'alpha', square: 'https://static.playgama.com/p-img/missing/square.png' },
    ]);

    const lines = await captureLogs(copyThumbnails);

    expect(await keys()).toEqual({ alpha: thumbnailKey('alpha', wideArt('alpha')) });
    expect(await squareKeys()).toEqual({ alpha: null });
    expect(lines).toContainEqual(expect.objectContaining({ context: 'Thumbnails', failed: 1 }));
    expect(await payloads('cache-purge')).toEqual([{ version: 1, gameSlugs: ['alpha'] }]);
  });

  const playgamaEntry = (art: string) => ({
    id: '1',
    slug: 'game-1',
    title: 'Game 1',
    gameURL: 'https://playgama.com/export/game/game-1',
    images: [art],
    mobileReady: ['For Desktop'],
    inGamePurchases: 'No',
    screenOrientation: { horizontal: true, vertical: true },
  });

  async function syncFeed(): Promise<void> {
    const jobId = await jobQueue.add('feed-sync', { version: 1, feedName: 'Playgama' });
    await (await Job.fromId(queues['feed-sync'], jobId))?.waitUntilFinished(feedSyncEvents, 10_000);
  }

  it('copies the new art under a new key after a Feed sync changes the image, keeping the old files', async () => {
    const firstArt = 'https://static.playgama.com/p-img/game-1/big.png';
    const newArt = 'https://static.playgama.com/p-img/game-1/big-v2.png';
    catalog = [playgamaEntry(firstArt)];
    await syncFeed();
    const firstKey = thumbnailKey('game-1', firstArt);
    await vi.waitFor(async () => expect(await keys()).toEqual({ 'game-1': firstKey }), {
      timeout: 20_000,
      interval: 100,
    });

    catalog = [playgamaEntry(newArt)];
    await syncFeed();

    const newKey = thumbnailKey('game-1', newArt);
    await vi.waitFor(async () => expect(await keys()).toEqual({ 'game-1': newKey }), {
      timeout: 20_000,
      interval: 100,
    });
    expect(newKey).not.toBe(firstKey);
    expect([...fakeS3.objects.keys()].sort()).toEqual(
      [...storedFiles(firstKey), ...storedFiles(newKey)].sort(),
    );
    await vi.waitFor(
      async () =>
        expect(await payloads('cache-purge')).toEqual(
          Array.from({ length: 4 }, () => ({ version: 1, gameSlugs: ['game-1'] })),
        ),
      { timeout: 20_000, interval: 100 },
    );
  });

  it('leaves the key null when the Feed changes the image while it is being copied', async () => {
    await addGames([{ slug: 'alpha' }, { slug: 'racer' }]);
    onImageRequest = async (path) => {
      if (path.includes('/racer/')) {
        await prisma.game.updateMany({
          where: { slug: 'racer' },
          data: { thumbnailUrl: wideArt('racer-v2') },
        });
      }
    };

    await copyThumbnails();

    expect(await keys()).toEqual({ alpha: thumbnailKey('alpha', wideArt('alpha')), racer: null });
    expect(await payloads('cache-purge')).toEqual([{ version: 1, gameSlugs: ['alpha'] }]);
  });

  it('counts each unsafe or broken source as one failure, leaves its key null and copies the rest', async () => {
    const art = (route: string) => `https://static.playgama.com/p-img/${route}/big.png`;
    const bad = {
      gone: art('missing'),
      'not-an-image': art('page'),
      'plain-http': 'http://static.playgama.com/p-img/plain-http/big.png',
      'huge-declared': art('huge-declared'),
      'huge-streamed': art('huge-streamed'),
      'redirect-loop': art('loop'),
      'four-redirects': art('hop-4'),
    };
    await addGames([
      { slug: 'alpha' },
      { slug: 'three-redirects', art: art('hop-3') },
      ...Object.entries(bad).map(([slug, badArt]) => ({ slug, art: badArt })),
    ]);

    const lines = await captureLogs(copyThumbnails);

    expect(await keys()).toEqual({
      alpha: thumbnailKey('alpha', wideArt('alpha')),
      'three-redirects': thumbnailKey('three-redirects', art('hop-3')),
      ...Object.fromEntries(Object.keys(bad).map((slug) => [slug, null])),
    });
    expect(lines).toContainEqual(
      expect.objectContaining({
        context: 'Thumbnails',
        level: 'warn',
        copied: 2,
        skipped: 0,
        failed: Object.keys(bad).length,
      }),
    );
  }, 30_000);

  it('counts a source that does not answer in time as failed and copies the rest', async () => {
    await addGames([
      { slug: 'alpha' },
      { slug: 'slow', art: 'https://static.playgama.com/p-img/slow/big.png' },
    ]);
    const env = workerEnv(true);
    const settings = thumbnailStorageSettings(env);
    if (!settings) {
      throw new Error('Storage settings are missing');
    }

    const result = await copyThumbnailsOf(prisma, new S3ObjectStorage(settings), 'Playgama', {
      imageOrigin: imagesOrigin(),
      downloadTimeoutMs: 300,
    });

    expect(result.counts).toEqual({ copied: 1, skipped: 0, failed: 1 });
    expect(await keys()).toEqual({ alpha: thumbnailKey('alpha', wideArt('alpha')), slow: null });
  });

  it('counts a Game as failed when storage answers 500 and copies the rest', async () => {
    await addGames([{ slug: 'alpha' }, { slug: 'bravo' }]);
    const failing = await fetch(`${fakeS3.url}/__fake/fail/1`, { method: 'POST' });
    expect(failing.status).toBe(204);

    const lines = await captureLogs(copyThumbnails);

    expect(Object.values(await keys()).filter((key) => key === null)).toHaveLength(1);
    expect(lines).toContainEqual(
      expect.objectContaining({ context: 'Thumbnails', copied: 1, failed: 1, level: 'warn' }),
    );
  });

  describe('metrics', () => {
    let metricsUrl: string;

    beforeAll(async () => {
      const port = await new Promise<number>((resolve) => {
        const probe = createServer().listen(0, '127.0.0.1', () => {
          const { port: free } = probe.address() as AddressInfo;
          probe.close(() => resolve(free));
        });
      });
      metricsUrl = `http://127.0.0.1:${port}/metrics`;
      await startWorker(true, { METRICS_PORT: String(port) });
    });

    afterAll(() => startWorker(true));

    function sample(body: string, series: string): number | undefined {
      const line = body.split('\n').find((text) => text.startsWith(`${series} `));
      return line === undefined ? undefined : Number(line.slice(series.length + 1));
    }

    it('counts copies by Feed and outcome to match the log line, and watches the thumbnails dead-letter queue', async () => {
      await addGames([
        { slug: 'alpha' },
        { slug: 'bravo' },
        { slug: 'gone', art: 'https://static.playgama.com/p-img/missing/big.png' },
      ]);
      await copyThumbnails();
      await prisma.game.updateMany({ where: { slug: 'bravo' }, data: { thumbnailKey: null } });

      const lines = await captureLogs(copyThumbnails);
      const body = await (await fetch(metricsUrl)).text();

      const thumbnailLines = lines.filter((line) => line.context === 'Thumbnails');
      expect(thumbnailLines).toEqual([
        expect.objectContaining({
          level: 'warn',
          feedName: 'Playgama',
          copied: 0,
          skipped: 1,
          failed: 1,
          durationMs: expect.any(Number),
        }),
      ]);
      expect(JSON.stringify(thumbnailLines)).not.toMatch(/https?:|thumbnails\/v1/);
      const series = (outcome: string) =>
        sample(body, `wgp_thumbnail_copies_total{feed="Playgama",outcome="${outcome}"}`);
      expect([series('copied'), series('skipped'), series('failed')]).toEqual([2, 1, 2]);
      expect(sample(body, 'wgp_queue_dead_letter_jobs{queue="thumbnails"}')).toBe(0);
    });
  });

  describe('pnpm thumbnails', () => {
    async function queueByHand(storage: boolean): Promise<string[]> {
      const messages: string[] = [];
      await queueJob('thumbnails', workerEnv(storage, { GAMEPIX_SID: 'test-sid' }), jobQueue, {
        log: (message) => messages.push(message),
      });
      return messages;
    }

    it('queues one thumbnails job per configured Feed', async () => {
      const messages = await queueByHand(true);

      const queued = await payloads('thumbnails');
      expect(queued).toHaveLength(2);
      expect(queued).toEqual(
        expect.arrayContaining([
          { version: 1, feedName: 'Playgama' },
          { version: 1, feedName: 'GamePix' },
        ]),
      );
      expect(messages).toHaveLength(2);
    });

    it('queues none and says so with storage off', async () => {
      const messages = await queueByHand(false);

      expect(await payloads('thumbnails')).toEqual([]);
      expect(messages).toEqual(['Thumbnail copies are off because THUMBNAIL_STORAGE_* is not set']);
    });
  });

  it('is queued for the Feed after a successful Feed sync, and not after a failed one', async () => {
    catalog = [
      {
        id: '1',
        slug: 'game-1',
        title: 'Game 1',
        gameURL: 'https://playgama.com/export/game/game-1',
        images: ['https://static.playgama.com/game-1/big.png'],
        mobileReady: ['For Desktop'],
        inGamePurchases: 'No',
        screenOrientation: { horizontal: true, vertical: true },
      },
    ];
    let jobId = await jobQueue.add('feed-sync', { version: 1, feedName: 'Playgama' });
    await (await Job.fromId(queues['feed-sync'], jobId))?.waitUntilFinished(feedSyncEvents, 10_000);
    expect(await payloads('thumbnails')).toEqual([{ version: 1, feedName: 'Playgama' }]);

    downloadError = new Error('Playgama export answered HTTP 503 at offset 0');
    jobId = await jobQueue.add('feed-sync', { version: 1, feedName: 'Playgama' });
    await expect(
      (await Job.fromId(queues['feed-sync'], jobId))?.waitUntilFinished(feedSyncEvents, 10_000),
    ).rejects.toThrow();
    expect(await payloads('thumbnails')).toHaveLength(1);
  });

  describe('without storage settings', () => {
    let bootLines: Record<string, unknown>[];

    beforeAll(async () => {
      bootLines = await captureLogs(() => startWorker(false));
    });

    afterAll(async () => {
      await startWorker(true);
    });

    it('says once at boot that copies are off and queues no thumbnails job after a sync', async () => {
      expect(bootLines).toContainEqual(
        expect.objectContaining({
          context: 'Thumbnails',
          message: 'Thumbnail copies are off because THUMBNAIL_STORAGE_* is not set',
        }),
      );
      catalog = [];
      const jobId = await jobQueue.add('feed-sync', { version: 1, feedName: 'Playgama' });
      await (
        await Job.fromId(queues['feed-sync'], jobId)
      )?.waitUntilFinished(feedSyncEvents, 10_000);

      expect(await payloads('thumbnails')).toEqual([]);
    });

    it('registers no thumbnails processor', async () => {
      await jobQueue.add('thumbnails', { version: 1, feedName: 'Playgama' });
      await new Promise((resolve) => setTimeout(resolve, 500));

      expect(await queues.thumbnails.getJobCountByTypes('waiting')).toBe(1);
      await queues.thumbnails.obliterate({ force: true });
    });
  });
});

describe('image origin override', () => {
  const required = {
    DATABASE_URL: 'postgresql://wgp:wgp@localhost:5432/wgp',
    REDIS_URL: 'redis://localhost:6379',
  };

  it('downloads GameDistribution art from GAMEDISTRIBUTION_GAME_ORIGIN when set, and from the art URL itself when not', () => {
    expect(imageOriginOverride(loadEnv(required), 'GameDistribution')).toBeUndefined();
    expect(
      imageOriginOverride(
        loadEnv({ ...required, GAMEDISTRIBUTION_GAME_ORIGIN: '' }),
        'GameDistribution',
      ),
    ).toBeUndefined();
    expect(
      imageOriginOverride(
        loadEnv({ ...required, GAMEDISTRIBUTION_GAME_ORIGIN: 'http://127.0.0.1:3009' }),
        'GameDistribution',
      ),
    ).toBe('http://127.0.0.1:3009');
  });
});
