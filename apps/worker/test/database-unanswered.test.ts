import { type AddressInfo, createServer } from 'node:net';
import type { INestApplicationContext } from '@nestjs/common';
import { PostgreSqlContainer, type StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import { RedisContainer, type StartedRedisContainer } from '@testcontainers/redis';
import { applyMigrations } from '@wgp/db';
import { type BlackHole, blackHoleProxy } from '@wgp/db/testing';
import { Queue } from 'bullmq';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { loadEnv } from '../src/common/env.js';
import { createWorker } from '../src/worker.js';

const freePort = () =>
  new Promise<number>((resolve) => {
    const probe = createServer().listen(0, '127.0.0.1', () => {
      const { port } = probe.address() as AddressInfo;
      probe.close(() => resolve(port));
    });
  });

describe('the worker while Postgres stops answering', () => {
  let postgres: StartedPostgreSqlContainer;
  let redis: StartedRedisContainer;
  let proxy: BlackHole;
  let worker: INestApplicationContext;
  let queue: Queue;

  beforeAll(async () => {
    [postgres, redis] = await Promise.all([
      new PostgreSqlContainer('postgres:18-alpine').start(),
      new RedisContainer('redis:8-alpine').start(),
    ]);
    applyMigrations(postgres.getConnectionUri());
    proxy = await blackHoleProxy(new URL(postgres.getConnectionUri()));
    worker = await createWorker(
      loadEnv({
        DATABASE_URL: proxy.url,
        REDIS_URL: redis.getConnectionUrl(),
        METRICS_PORT: String(await freePort()),
      }),
    );
    queue = new Queue('site-stats-rollup', { connection: { url: redis.getConnectionUrl() } });
  }, 120_000);

  afterAll(async () => {
    proxy?.heal();
    await worker?.close();
    await queue?.close();
    await proxy?.close();
    await Promise.all([postgres?.stop(), redis?.stop()]);
  }, 60_000);

  async function attemptOutcome(jobId: string, withinMs: number) {
    const deadline = Date.now() + withinMs;
    while (Date.now() < deadline) {
      const job = await queue.getJob(jobId);
      if (job?.finishedOn) return { failedReason: job.failedReason, finished: true };
      if (job?.failedReason) return { failedReason: job.failedReason, finished: false };
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
    return undefined;
  }

  it('fails a job within its query limit instead of stalling the queue, and runs the next job once Postgres answers', async () => {
    const before = await queue.add('site-stats-rollup', { version: 1 });
    expect(await attemptOutcome(before.id ?? '', 30_000)).toEqual({
      failedReason: undefined,
      finished: true,
    });

    proxy.swallow();
    const stalled = await queue.add('site-stats-rollup', { version: 1 }, { attempts: 1 });
    const outcome = await attemptOutcome(stalled.id ?? '', 90_000);
    expect(outcome?.failedReason).toMatch(/timeout/i);

    proxy.heal();
    const after = await queue.add('site-stats-rollup', { version: 1 });
    expect(await attemptOutcome(after.id ?? '', 30_000)).toEqual({
      failedReason: undefined,
      finished: true,
    });
  }, 180_000);
});
