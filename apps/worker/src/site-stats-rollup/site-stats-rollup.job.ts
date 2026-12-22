import { Inject, Injectable, type OnApplicationBootstrap } from '@nestjs/common';
import { PrismaClient } from '@wgp/db';
import type { JobQueue } from '@wgp/jobs';
import type { Redis } from 'ioredis';
import { JOB_QUEUE, REDIS } from '../common/tokens.js';
import { rollUpRoomStats } from './roll-up-room-stats.js';
import { rollUpSiteStats } from './roll-up-site-stats.js';

const everyFiveMinutes = '*/5 * * * *';

@Injectable()
export class SiteStatsRollupJob implements OnApplicationBootstrap {
  constructor(
    @Inject(JOB_QUEUE) private readonly jobQueue: JobQueue,
    @Inject(PrismaClient) private readonly prisma: PrismaClient,
    @Inject(REDIS) private readonly redis: Redis,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    this.jobQueue.process('site-stats-rollup', async () => {
      const now = new Date();
      await rollUpSiteStats(this.prisma, now);
      await rollUpRoomStats(this.prisma, this.redis, now);
    });
    await this.jobQueue.schedule(
      'site-stats-rollup',
      { version: 1 },
      everyFiveMinutes,
      'site-stats-rollup',
    );
  }
}
