import type { INestApplicationContext } from '@nestjs/common';
import { PostgreSqlContainer, type StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import { RedisContainer, type StartedRedisContainer } from '@testcontainers/redis';
import { applyMigrations } from '@wgp/db';
import { BullMqJobQueue } from '@wgp/jobs';
import { captureLogs, type FakeSentry, startFakeSentry } from '@wgp/observability/testing';
import { Queue } from 'bullmq';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { loadEnv } from '../src/common/env.js';
import { PLAYGAMA } from '../src/feed-sync/playgama-source.js';
import { createWorker, startWorkerSentry } from '../src/worker.js';

const playerEmail = ['player', 'example.com'].join('@');

describe('worker error reporting and job log lines', () => {
  let postgres: StartedPostgreSqlContainer;
  let redis: StartedRedisContainer;
  let sentry: FakeSentry;
  let worker: INestApplicationContext;
  let jobQueue: BullMqJobQueue;
  let startupLines: Record<string, unknown>[];

  beforeAll(async () => {
    [postgres, redis, sentry] = await Promise.all([
      new PostgreSqlContainer('postgres:18-alpine').start(),
      new RedisContainer('redis:8-alpine').start(),
      startFakeSentry(),
    ]);
    applyMigrations(postgres.getConnectionUri());
    const env = loadEnv({
      DATABASE_URL: postgres.getConnectionUri(),
      REDIS_URL: redis.getConnectionUrl(),
      PLAYGAMA_FEED: 'on',
      SENTRY_DSN: sentry.dsn,
      SENTRY_ENVIRONMENT: 'test',
      SENTRY_RELEASE: 'release-sha-1',
    });
    startupLines = await captureLogs(async () => {
      startWorkerSentry(env);
      worker = await createWorker(env, {
        [PLAYGAMA]: async () => {
          throw new Error(`Playgama export refused ${playerEmail}`);
        },
      });
    });
    jobQueue = new BullMqJobQueue(redis.getConnectionUrl(), () => undefined);
  });

  afterAll(async () => {
    await worker?.close();
    await jobQueue?.close();
    await sentry?.stop();
    await Promise.all([postgres?.stop(), redis?.stop()]);
  });

  it('reports a job once, scrubbed and tagged, when it is dead-lettered, and never for its retries', async () => {
    const deadLetters = new Queue('feed-sync-dlq', {
      connection: { url: redis.getConnectionUrl() },
    });
    let jobId = '';
    const lines = await captureLogs(async () => {
      jobId = await jobQueue.add('feed-sync', { version: 1, feedName: PLAYGAMA });
      await vi.waitFor(async () => expect(await deadLetters.getWaitingCount()).toBe(1), {
        timeout: 15_000,
        interval: 250,
      });
    });
    await deadLetters.close();

    const event = await sentry.waitForEvent((sent) => sent.tags?.jobId === jobId);
    expect(event).toMatchObject({
      release: 'release-sha-1',
      environment: 'test',
      tags: { job: 'feed-sync', jobId, app: 'worker' },
      exception: { values: [{ value: 'Playgama export refused [email]' }] },
    });
    await new Promise((resolve) => setTimeout(resolve, 500));
    expect(await sentry.events()).toHaveLength(1);
    expect(JSON.stringify(await sentry.envelopes())).not.toContain(playerEmail);

    const feedSyncLines = lines.filter((line) => line.context === 'FeedSync');
    expect(feedSyncLines).toHaveLength(3);
    for (const line of feedSyncLines) {
      expect(line.requestId).toBe(`job:feed-sync:${jobId}`);
    }
  }, 30_000);

  it('tags log lines written during a job with the job', async () => {
    const completed = new Queue('cache-purge', { connection: { url: redis.getConnectionUrl() } });
    let jobId = '';
    const lines = await captureLogs(async () => {
      jobId = await jobQueue.add('cache-purge', { version: 1, gameSlugs: ['game-1'] });
      await vi.waitFor(async () => expect(await completed.getCompletedCount()).toBe(1), {
        timeout: 10_000,
        interval: 250,
      });
    });
    await completed.close();

    expect(lines.filter((line) => line.context === 'CachePurge')).toEqual([
      expect.objectContaining({ level: 'warn', requestId: `job:cache-purge:${jobId}` }),
    ]);
  });

  it('says Sentry is on in one start-up line and writes start-up lines without a requestId', () => {
    expect(startupLines.filter((line) => line.context === 'Sentry')).toEqual([
      expect.objectContaining({ level: 'log', sentry: 'on' }),
    ]);
    expect(startupLines.length).toBeGreaterThan(1);
    for (const line of startupLines) {
      expect(line).not.toHaveProperty('requestId');
    }
  });
});
