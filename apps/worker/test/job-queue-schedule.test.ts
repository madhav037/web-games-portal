import { RedisContainer, type StartedRedisContainer } from '@testcontainers/redis';
import { BullMqJobQueue } from '@wgp/jobs';
import { JobScheduler, Queue } from 'bullmq';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

const everyMinute = '* * * * *';

describe('scheduling a job on boot', () => {
  let redis: StartedRedisContainer;
  let jobQueue: BullMqJobQueue;
  let queue: Queue;

  beforeAll(async () => {
    redis = await new RedisContainer('redis:8-alpine').start();
    queue = new Queue('stats-rollup', { connection: { url: redis.getConnectionUrl() } });
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    await jobQueue.close();
    await queue.obliterate({ force: true });
  });

  afterAll(async () => {
    await queue?.close();
    await redis?.stop();
  });

  it('keeps the schedule when the clock was read just before a slot its own worker has already started', async () => {
    const slot = Math.floor(Date.now() / 60_000) * 60_000;
    const upsert = JobScheduler.prototype.upsertJobScheduler;
    let staleClockReads = 0;
    let releaseNextIteration = () => {};
    const nextIterationHeld = new Promise<void>((resolve) => {
      vi.spyOn(JobScheduler.prototype, 'upsertJobScheduler').mockImplementation(async function (
        this: JobScheduler,
        ...args
      ) {
        const [, , , , , { override }] = args;
        if (!override) {
          resolve();
          await new Promise<void>((release) => (releaseNextIteration = release));
        } else if (staleClockReads > 0) {
          staleClockReads -= 1;
          vi.spyOn(Date, 'now').mockReturnValueOnce(slot - 1_000);
        }
        return upsert.apply(this, args);
      });
    });
    let finishRun = () => {};
    const runFinished = new Promise<void>((resolve) => (finishRun = resolve));
    jobQueue = new BullMqJobQueue(redis.getConnectionUrl(), () => undefined);

    staleClockReads = 1;
    await jobQueue.schedule('stats-rollup', { version: 1 }, everyMinute, 'stats-rollup');
    jobQueue.process('stats-rollup', () => runFinished);
    await nextIterationHeld;
    staleClockReads = 1;

    try {
      await expect(
        jobQueue.schedule('stats-rollup', { version: 1 }, everyMinute, 'stats-rollup'),
      ).resolves.toBeUndefined();
    } finally {
      releaseNextIteration();
      finishRun();
    }
    const [scheduler, ...others] = await queue.getJobSchedulers();
    expect(others).toEqual([]);
    expect(scheduler).toMatchObject({ key: 'stats-rollup', pattern: everyMinute });
    expect(scheduler?.next).toBeGreaterThan(slot);
  });
});
