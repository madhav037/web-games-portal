import { Inject, Injectable, type OnApplicationBootstrap } from '@nestjs/common';
import { PrismaClient } from '@wgp/db';
import type { JobQueue } from '@wgp/jobs';
import { JOB_QUEUE } from '../common/tokens.js';
import { rollUpStats } from './roll-up-stats.js';

const everyMinute = '* * * * *';

@Injectable()
export class StatsRollupJob implements OnApplicationBootstrap {
  constructor(
    @Inject(JOB_QUEUE) private readonly jobQueue: JobQueue,
    @Inject(PrismaClient) private readonly prisma: PrismaClient,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    this.jobQueue.process('stats-rollup', () => rollUpStats(this.prisma, new Date()));
    await this.jobQueue.schedule('stats-rollup', { version: 1 }, everyMinute, 'stats-rollup');
  }
}
