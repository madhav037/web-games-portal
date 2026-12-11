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
import { loadEnv } from '../src/common/env.js';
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

  const images = createServer((request, response) => {
    if (request.url?.includes('/missing/')) {
      response.writeHead(404).end();
      return;
    }
    response.writeHead(200, { 'content-type': 'image/png' }).end(png);
  });

  function imagesOrigin(): string {
    return `http://127.0.0.1:${(images.address() as AddressInfo).port}`;
  }

  async function startWorker(storage: boolean): Promise<void> {
    await worker?.close();
    worker = await createWorker(
      loadEnv({
        DATABASE_URL: postgres.getConnectionUri(),
        REDIS_URL: redis.getConnectionUrl(),
        PLAYGAMA_GAME_ORIGIN: imagesOrigin(),
        ...(storage
          ? {
              THUMBNAIL_STORAGE_ENDPOINT: fakeS3.url,
              THUMBNAIL_STORAGE_BUCKET: bucket,
              THUMBNAIL_STORAGE_ACCESS_KEY_ID: 'test-access-key-id',
              THUMBNAIL_STORAGE_SECRET_ACCESS_KEY: 'test-secret-access-key',
            }
          : {}),
      }),
      {
        Playgama: async () => {
          if (downloadError) {
            throw downloadError;
          }
          return catalog;
        },
      },
    );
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
    await new Promise<void>((resolve) => images.close(() => resolve()));
    await Promise.all([postgres?.stop(), redis?.stop()]);
  });

  beforeEach(async () => {
    await prisma.$executeRaw`TRUNCATE admin_actions, favorites, play_history, ratings, play_events, game_stats_daily, reports, challenges, game_categories, game_tags, categories, tags, game_health_checks, health_check_runs, feed_sync_runs, games, feeds`;
    await Promise.all(Object.values(queues).map((queue) => queue.obliterate({ force: true })));
    fakeS3.objects.clear();
    fakeS3.writes.length = 0;
    catalog = [];
    downloadError = undefined;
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
