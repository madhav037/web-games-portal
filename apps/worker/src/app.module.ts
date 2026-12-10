import {
  type DynamicModule,
  Inject,
  Logger,
  Module,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { createPrismaClient, PrismaClient } from '@wgp/db';
import { BullMqJobQueue, type JobQueue } from '@wgp/jobs';
import { captureError, runWithRequestId } from '@wgp/observability';
import { CachePurgeJob } from './cache-purge/cache-purge.job.js';
import { Env } from './common/env.js';
import { CATALOG_SOURCES, JOB_QUEUE } from './common/tokens.js';
import { FeedSyncJob } from './feed-sync/feed-sync.job.js';
import { type CatalogSource, playgamaCatalogSource } from './feed-sync/playgama-source.js';
import { PLAYGAMA } from './feed-sync/sync-feed.js';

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
        {
          provide: JOB_QUEUE,
          useFactory: () => {
            const logger = new Logger('JobQueue');
            return new BullMqJobQueue(env.REDIS_URL, (error) => logger.error(error), {
              runInContext: (job, run) => runWithRequestId(`job:${job.name}:${job.id}`, run),
              onDeadLetter: (job, error) => captureError(error, { job: job.name, jobId: job.id }),
            });
          },
        },
        { provide: PrismaClient, useFactory: () => createPrismaClient(env.DATABASE_URL) },
        { provide: CATALOG_SOURCES, useValue: catalogSources },
        FeedSyncJob,
        CachePurgeJob,
      ],
    };
  }

  async onApplicationShutdown(): Promise<void> {
    await this.jobQueue.close();
    await this.prisma.$disconnect();
  }
}
