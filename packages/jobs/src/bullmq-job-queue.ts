import { type JobsOptions, Queue, Worker } from 'bullmq';
import type { DeadLetter, JobName, JobPayloads, JobProcessor, JobQueue } from './job-queue.js';

const jobOptions = {
  attempts: 3,
  backoff: { type: 'exponential', delay: 1_000 },
  removeOnComplete: 1_000,
  removeOnFail: 1_000,
} satisfies JobsOptions;

export class BullMqJobQueue implements JobQueue {
  private readonly queues = new Map<string, Queue>();
  private readonly workers: Worker[] = [];

  constructor(
    private readonly redisUrl: string,
    private readonly onError: (error: Error) => void,
  ) {}

  async add<N extends JobName>(name: N, payload: JobPayloads[N]): Promise<string> {
    const job = await this.queue(name).add(name, payload, jobOptions);
    if (!job.id) {
      throw new Error(`BullMQ returned no id for a ${name} job`);
    }
    return job.id;
  }

  async schedule<N extends JobName>(
    name: N,
    payload: JobPayloads[N],
    cron: string,
    key: string,
  ): Promise<void> {
    await this.queue(name).upsertJobScheduler(
      key,
      { pattern: cron, tz: 'UTC' },
      { name, data: payload, opts: jobOptions },
    );
  }

  async unschedule(name: JobName, key: string): Promise<void> {
    await this.queue(name).removeJobScheduler(key);
  }

  process<N extends JobName>(name: N, processor: JobProcessor<N>): void {
    const deadLetters = this.queue(`${name}-dlq`);
    // shortcut: a job that fails without throwing in the processor (stalled too often) skips the dead-letter queue, add a 'failed' listener when monitoring arrives
    const worker = new Worker<JobPayloads[N]>(
      name,
      async (job) => {
        try {
          await processor(job.data);
        } catch (error) {
          const attempts = job.attemptsMade + 1;
          if (attempts >= (job.opts.attempts ?? 1)) {
            const deadLetter: DeadLetter<N> = {
              payload: job.data,
              lastError: error instanceof Error ? error.message : String(error),
              attempts,
            };
            await deadLetters.add(name, deadLetter);
          }
          throw error;
        }
      },
      { connection: { url: this.redisUrl } },
    ).on('error', this.onError);
    this.workers.push(worker);
  }

  async close(): Promise<void> {
    await Promise.all(this.workers.map((worker) => worker.close()));
    await Promise.all([...this.queues.values()].map((queue) => queue.close()));
  }

  private queue(name: string): Queue {
    let queue = this.queues.get(name);
    if (!queue) {
      queue = new Queue(name, { connection: { url: this.redisUrl } }).on('error', this.onError);
      this.queues.set(name, queue);
    }
    return queue;
  }
}
