import { Inject, Injectable, type OnApplicationBootstrap } from '@nestjs/common';
import { PrismaClient } from '@wgp/db';
import type { JobQueue } from '@wgp/jobs';
import { Env } from '../common/env.js';
import { WorkerMetrics } from '../common/metrics.js';
import { CATALOG_SOURCES, JOB_QUEUE } from '../common/tokens.js';
import type { CatalogSource } from './playgama-source.js';
import { PLAYGAMA, syncFeed } from './sync-feed.js';

const nightlyAt3Utc = '0 3 * * *';

@Injectable()
export class FeedSyncJob implements OnApplicationBootstrap {
  constructor(
    @Inject(JOB_QUEUE) private readonly jobQueue: JobQueue,
    @Inject(PrismaClient) private readonly prisma: PrismaClient,
    @Inject(CATALOG_SOURCES) private readonly catalogSources: Record<string, CatalogSource>,
    @Inject(Env) private readonly env: Env,
    @Inject(WorkerMetrics) private readonly metrics: WorkerMetrics,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    this.jobQueue.process('feed-sync', async ({ feedName }) => {
      const source = this.catalogSources[feedName];
      if (!source) {
        throw new Error(`No source for Feed "${feedName}"`);
      }
      let gameSlugs: string[];
      try {
        gameSlugs = await syncFeed(this.prisma, feedName, source, {
          playgamaClid: this.env.PLAYGAMA_CLID,
          onRunRecorded: (status) => this.metrics.countFeedSyncRun(feedName, status),
        });
      } finally {
        await this.jobQueue.add('health-check', { version: 1, feedName });
      }
      if (gameSlugs.length > 0) {
        await this.jobQueue.add('cache-purge', { version: 1, gameSlugs });
      }
    });
    await this.jobQueue.schedule('feed-sync', { version: 1, feedName: PLAYGAMA }, nightlyAt3Utc);
  }
}
