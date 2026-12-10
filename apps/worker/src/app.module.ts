import {
  type DynamicModule,
  Inject,
  Logger,
  Module,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { createPrismaClient, PrismaClient } from '@wgp/db';
import { BullMqJobQueue, type JobQueue } from '@wgp/jobs';
import { CachePurgeJob } from './cache-purge/cache-purge.job.js';
import { Env } from './common/env.js';
import { FEEDS, JOB_QUEUE } from './common/tokens.js';
import type { CatalogSource } from './feed-sync/feed-adapter.js';
import { FeedSyncJob } from './feed-sync/feed-sync.job.js';
import { configuredFeeds } from './feed-sync/feeds.js';
import { HealthCheckJob } from './health-check/health-check.job.js';
import { ReportedGamesCheckJob } from './health-check/reported-games-check.job.js';

@Module({})
export class AppModule implements OnApplicationShutdown {
  constructor(
    @Inject(JOB_QUEUE) private readonly jobQueue: JobQueue,
    @Inject(PrismaClient) private readonly prisma: PrismaClient,
  ) {}

  static forEnv(env: Env, downloads?: Partial<Record<string, CatalogSource>>): DynamicModule {
    return {
      module: AppModule,
      providers: [
        { provide: Env, useValue: env },
        {
          provide: JOB_QUEUE,
          useFactory: () => {
            const logger = new Logger('JobQueue');
            return new BullMqJobQueue(env.REDIS_URL, (error) => logger.error(error));
          },
        },
        { provide: PrismaClient, useFactory: () => createPrismaClient(env.DATABASE_URL) },
        { provide: FEEDS, useValue: configuredFeeds(env, downloads) },
        FeedSyncJob,
        CachePurgeJob,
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
