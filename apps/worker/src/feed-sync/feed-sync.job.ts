import { Inject, Injectable, type OnApplicationBootstrap } from '@nestjs/common';
import { PrismaClient } from '@wgp/db';
import type { JobQueue } from '@wgp/jobs';
import { JOB_QUEUE } from '../common/tokens.js';
import { syncFeed } from './sync-feed.js';

export const NIGHTLY_AT_3_UTC = '0 3 * * *';

@Injectable()
export class FeedSyncJob implements OnApplicationBootstrap {
  constructor(
    @Inject(JOB_QUEUE) private readonly jobQueue: JobQueue,
    @Inject(PrismaClient) private readonly prisma: PrismaClient,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    this.jobQueue.process('feed-sync', (payload) => syncFeed(this.prisma, payload.feedName));
    await this.jobQueue.schedule(
      'feed-sync',
      { version: 1, feedName: 'Playgama' },
      NIGHTLY_AT_3_UTC,
    );
  }
}
