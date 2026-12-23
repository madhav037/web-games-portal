import { Inject, Injectable, Logger, type OnApplicationBootstrap } from '@nestjs/common';
import { PrismaClient } from '@wgp/db';
import type { JobQueue } from '@wgp/jobs';
import { FEEDS, JOB_QUEUE } from '../common/tokens.js';
import { Env, thumbnailStorageSettings } from '../common/env.js';
import { WorkerMetrics } from '../common/metrics.js';
import { type ConfiguredFeed, feedsOff } from './feeds.js';
import { forgetPurgedGameSlugs, syncFeed } from './sync-feed.js';

@Injectable()
export class FeedSyncJob implements OnApplicationBootstrap {
  private readonly logger = new Logger('FeedSync');

  constructor(
    @Inject(JOB_QUEUE) private readonly jobQueue: JobQueue,
    @Inject(PrismaClient) private readonly prisma: PrismaClient,
    @Inject(FEEDS) private readonly feeds: ConfiguredFeed[],
    @Inject(Env) private readonly env: Env,
    @Inject(WorkerMetrics) private readonly metrics: WorkerMetrics,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    this.jobQueue.process('feed-sync', async ({ feedName }) => {
      const feed = this.feeds.find(({ name }) => name === feedName);
      if (!feed) {
        throw new Error(`No source for Feed "${feedName}"`);
      }
      let gameSlugs: string[];
      try {
        gameSlugs = await syncFeed(this.prisma, feedName, feed.adapter, {
          onRunRecorded: (status) => this.metrics.countFeedSyncRun(feedName, status),
        });
      } finally {
        await this.jobQueue.add('health-check', { version: 1, feedName });
      }
      if (gameSlugs.length > 0) {
        await this.jobQueue.add('cache-purge', { version: 1, gameSlugs });
        await forgetPurgedGameSlugs(this.prisma, feedName);
      }
      if (thumbnailStorageSettings(this.env)) {
        await this.jobQueue.add('thumbnails', { version: 1, feedName });
      }
    });
    for (const { name, cron } of this.feeds) {
      await this.jobQueue.schedule('feed-sync', { version: 1, feedName: name }, cron, name);
    }
    for (const { name, reason } of feedsOff(this.env)) {
      await this.jobQueue.unschedule('feed-sync', name);
      this.logger.log(reason);
    }
  }
}
