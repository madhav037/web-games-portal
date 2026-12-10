import {
  type DynamicModule,
  Inject,
  Logger,
  Module,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { createPrismaClient, PrismaClient } from '@wgp/db';
import { BullMqJobQueue, type JobQueue } from '@wgp/jobs';
import { captureError, MetricsEndpoint, runWithRequestId } from '@wgp/observability';
import { CachePurgeJob } from './cache-purge/cache-purge.job.js';
import { Env } from './common/env.js';
import { WorkerMetrics } from './common/metrics.js';
import { CATALOG_SOURCES, JOB_QUEUE } from './common/tokens.js';
import { FeedSyncJob } from './feed-sync/feed-sync.job.js';
import { type CatalogSource, playgamaCatalogSource } from './feed-sync/playgama-source.js';
import { PLAYGAMA } from './feed-sync/sync-feed.js';
import { PlayEventsJob } from './play-events/play-events.job.js';
import { PlayEventsRetentionJob } from './play-events-retention/play-events-retention.job.js';
import { StatsRollupJob } from './stats-rollup/stats-rollup.job.js';
import { HealthCheckJob } from './health-check/health-check.job.js';
import { ReportedGamesCheckJob } from './health-check/reported-games-check.job.js';

@Module({})
export class AppModule implements OnApplicationShutdown {
  constructor(
    @Inject(JOB_QUEUE) private readonly jobQueue: JobQueue,
    @Inject(PrismaClient) private readonly prisma: PrismaClient,
  ) {}

  static forEnv(
    env: Env,
    catalogSources: Record<string, CatalogSource> = {
      [PLAYGAMA]: playgamaCatalogSource(env.PLAYGAMA_EXPORT_URL),
    },
  ): DynamicModule {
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
        { provide: PrismaClient, useFactory: () => createPrismaClient(env.DATABASE_URL) },
        { provide: CATALOG_SOURCES, useValue: catalogSources },
        FeedSyncJob,
        CachePurgeJob,
        PlayEventsJob,
        StatsRollupJob,
        PlayEventsRetentionJob,
        HealthCheckJob,
        ReportedGamesCheckJob,
      ],
    };
  }

  async onApplicationShutdown(): Promise<void> {
    await this.jobQueue.close();
    await this.prisma.$disconnect();
  }
}
