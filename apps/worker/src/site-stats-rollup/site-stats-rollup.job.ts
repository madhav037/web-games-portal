import { Inject, Injectable, type OnApplicationBootstrap } from '@nestjs/common';
import { PrismaClient } from '@wgp/db';
import type { JobQueue } from '@wgp/jobs';
import { JOB_QUEUE } from '../common/tokens.js';
import { rollUpSiteStats } from './roll-up-site-stats.js';

const everyFiveMinutes = '*/5 * * * *';

@Injectable()
export class SiteStatsRollupJob implements OnApplicationBootstrap {
  constructor(
    @Inject(JOB_QUEUE) private readonly jobQueue: JobQueue,
    @Inject(PrismaClient) private readonly prisma: PrismaClient,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    this.jobQueue.process('site-stats-rollup', () => rollUpSiteStats(this.prisma, new Date()));
    await this.jobQueue.schedule(
      'site-stats-rollup',
      { version: 1 },
      everyFiveMinutes,
      'site-stats-rollup',
    );
  }
}
