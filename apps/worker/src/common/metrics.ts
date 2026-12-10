import type { JobName, JobOutcome, JobQueue } from '@wgp/jobs';
import { Counter, Gauge, metricNames, metricsRegistry } from '@wgp/observability';
import type { FeedSyncRunStatus } from '../feed-sync/sync-feed.js';

const queueStates = ['waiting', 'active', 'delayed', 'failed'] as const;

export class WorkerMetrics {
  readonly registry = metricsRegistry();

  private readonly jobs = new Counter({
    name: metricNames.jobs,
    help: 'Job attempts by job name and outcome',
    labelNames: ['job', 'outcome'],
    registers: [this.registry],
  });

  private readonly feedSyncRuns = new Counter({
    name: metricNames.feedSyncRuns,
    help: 'Feed sync runs recorded, by Feed and status',
    labelNames: ['feed', 'status'],
    registers: [this.registry],
  });

  countJob(job: JobName, outcome: JobOutcome): void {
    this.jobs.inc({ job, outcome });
  }

  countFeedSyncRun(feed: string, status: FeedSyncRunStatus): void {
    this.feedSyncRuns.inc({ feed, status });
  }

  watchQueues(jobQueue: JobQueue): void {
    new Gauge({
      name: metricNames.queueJobs,
      help: 'Jobs in each queue by state, read on every scrape',
      labelNames: ['queue', 'state'],
      registers: [this.registry],
      async collect() {
        for (const [queue, counts] of Object.entries(await jobQueue.counts())) {
          for (const state of queueStates) {
            this.set({ queue, state }, counts[state]);
          }
        }
      },
    });
    new Gauge({
      name: metricNames.queueDeadLetterJobs,
      help: "Jobs in each queue's dead-letter queue, read on every scrape",
      labelNames: ['queue'],
      registers: [this.registry],
      async collect() {
        for (const [queue, { deadLetter }] of Object.entries(await jobQueue.counts())) {
          this.set({ queue }, deadLetter);
        }
      },
    });
  }
}
