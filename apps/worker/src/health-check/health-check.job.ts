import { Inject, Injectable, type OnApplicationBootstrap } from '@nestjs/common';
import { PrismaClient } from '@wgp/db';
import type { JobQueue } from '@wgp/jobs';
import { Env } from '../common/env.js';
import { JOB_QUEUE } from '../common/tokens.js';
import { checkedFeeds, checkFeedHealth } from './check-feed-health.js';
import { forgetPurgedGameSlugs } from './unpurged-game-slugs.js';

@Injectable()
export class HealthCheckJob implements OnApplicationBootstrap {
  constructor(
    @Inject(JOB_QUEUE) private readonly jobQueue: JobQueue,
    @Inject(PrismaClient) private readonly prisma: PrismaClient,
    @Inject(Env) private readonly env: Env,
  ) {}

  onApplicationBootstrap(): void {
    this.jobQueue.process('health-check', async ({ feedName }) => {
      const gameSlugs = await checkFeedHealth(this.prisma, feedName, checkedFeeds(this.env));
      if (gameSlugs.length > 0) {
        await this.jobQueue.add('cache-purge', { version: 1, gameSlugs });
        await forgetPurgedGameSlugs(this.prisma, feedName, gameSlugs);
      }
    });
  }
}
