import {
  type DynamicModule,
  Inject,
  Logger,
  Module,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { createPrismaClient, PrismaClient } from '@wgp/db';
import { BullMqJobQueue, type JobQueue } from '@wgp/jobs';
import { Env } from './common/env.js';
import { JOB_QUEUE } from './common/tokens.js';
import { FeedSyncJob } from './feed-sync/feed-sync.job.js';

@Module({})
export class AppModule implements OnApplicationShutdown {
  constructor(
    @Inject(JOB_QUEUE) private readonly jobQueue: JobQueue,
    @Inject(PrismaClient) private readonly prisma: PrismaClient,
  ) {}

  static forEnv(env: Env): DynamicModule {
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
        FeedSyncJob,
      ],
    };
  }

  async onApplicationShutdown(): Promise<void> {
    await this.jobQueue.close();
    await this.prisma.$disconnect();
  }
}
