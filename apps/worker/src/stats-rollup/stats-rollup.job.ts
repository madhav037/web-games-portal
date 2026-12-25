import { Inject, Injectable, type OnApplicationBootstrap } from '@nestjs/common';
import { PrismaClient } from '@wgp/db';
import type { JobQueue } from '@wgp/jobs';
import type { Redis } from 'ioredis';
import { JOB_QUEUE, REDIS } from '../common/tokens.js';
import { rollUpStats } from './roll-up-stats.js';
import { settlePastDays } from './unsettled-days.js';

const everyMinute = '* * * * *';

@Injectable()
export class StatsRollupJob implements OnApplicationBootstrap {
  constructor(
    @Inject(JOB_QUEUE) private readonly jobQueue: JobQueue,
    @Inject(PrismaClient) private readonly prisma: PrismaClient,
    @Inject(REDIS) private readonly redis: Redis,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    this.jobQueue.process('stats-rollup', async () => {
      const now = new Date();
      await rollUpStats(this.prisma, now);
      await settlePastDays(this.prisma, this.redis, now);
    });
    await this.jobQueue.schedule('stats-rollup', { version: 1 }, everyMinute, 'stats-rollup');
  }
}
