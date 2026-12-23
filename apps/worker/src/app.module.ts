import {
  type DynamicModule,
  Inject,
  Logger,
  Module,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { createPrismaClient, PrismaClient } from '@wgp/db';
import { BullMqJobQueue, type JobQueue } from '@wgp/jobs';
import { Redis } from 'ioredis';
import { captureError, MetricsEndpoint, runWithRequestId } from '@wgp/observability';
import { CachePurgeJob } from './cache-purge/cache-purge.job.js';
import { ChatRetentionJob } from './chat-retention/chat-retention.job.js';
import { Env } from './common/env.js';
import { WorkerMetrics } from './common/metrics.js';
import { FEEDS, JOB_QUEUE, REDIS } from './common/tokens.js';
import type { CatalogSource } from './feed-sync/feed-adapter.js';
import { FeedSyncJob } from './feed-sync/feed-sync.job.js';
import { configuredFeeds } from './feed-sync/feeds.js';
import { PlayEventsJob } from './play-events/play-events.job.js';
import { PlayEventsRetentionJob } from './play-events-retention/play-events-retention.job.js';
import { SiteStatsRollupJob } from './site-stats-rollup/site-stats-rollup.job.js';
import { StatsRollupJob } from './stats-rollup/stats-rollup.job.js';
import { HealthCheckJob } from './health-check/health-check.job.js';
import { ReportedGamesCheckJob } from './health-check/reported-games-check.job.js';
import { ThumbnailsJob } from './thumbnails/thumbnails.job.js';

const jobTimeouts = { connectionTimeoutMillis: 10_000, query_timeout: 60_000 };

@Module({})
export class AppModule implements OnApplicationShutdown {
  constructor(
    @Inject(JOB_QUEUE) private readonly jobQueue: JobQueue,
    @Inject(PrismaClient) private readonly prisma: PrismaClient,
    @Inject(REDIS) private readonly redis: Redis,
  ) {}

  static forEnv(env: Env, downloads?: Partial<Record<string, CatalogSource>>): DynamicModule {
    return {
      module: AppModule,
      providers: [
        { provide: Env, useValue: env },
        WorkerMetrics,
        {
          provide: JOB_QUEUE,
          inject: [WorkerMetrics],
          useFactory: (metrics: WorkerMetrics) => {
            const logger = new Logger('JobQueue');
            return new BullMqJobQueue(env.REDIS_URL, (error) => logger.error(error), {
              runInContext: (job, run) => runWithRequestId(`job:${job.name}:${job.id}`, run),
              onDeadLetter: (job, error) => captureError(error, { job: job.name, jobId: job.id }),
              onOutcome: (job, outcome) => metrics.countJob(job.name, outcome),
            });
          },
        },
        {
          provide: MetricsEndpoint,
          inject: [WorkerMetrics, JOB_QUEUE],
          useFactory: (metrics: WorkerMetrics, jobQueue: JobQueue) => {
            metrics.watchQueues(jobQueue);
            return new MetricsEndpoint(env.METRICS_PORT, metrics.registry, new Logger('Metrics'));
          },
        },
        {
          provide: PrismaClient,
          useFactory: () => createPrismaClient(env.DATABASE_URL, jobTimeouts),
        },
        { provide: REDIS, useFactory: () => new Redis(env.REDIS_URL) },
        { provide: FEEDS, useValue: configuredFeeds(env, downloads) },
        FeedSyncJob,
        CachePurgeJob,
        PlayEventsJob,
        StatsRollupJob,
        SiteStatsRollupJob,
        PlayEventsRetentionJob,
        ChatRetentionJob,
        HealthCheckJob,
        ReportedGamesCheckJob,
        ThumbnailsJob,
      ],
    };
  }

  async onApplicationShutdown(): Promise<void> {
    await this.jobQueue.close();
    await this.prisma.$disconnect();
    this.redis.disconnect();
  }
}
