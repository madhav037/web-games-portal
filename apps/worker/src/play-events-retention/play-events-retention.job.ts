import { Inject, Injectable, type OnApplicationBootstrap } from '@nestjs/common';
import { PrismaClient } from '@wgp/db';
import type { JobQueue } from '@wgp/jobs';
import { JOB_QUEUE } from '../common/tokens.js';
import { deleteOldPlayEvents } from './delete-old-play-events.js';

const nightlyAt0330Utc = '30 3 * * *';

@Injectable()
export class PlayEventsRetentionJob implements OnApplicationBootstrap {
  constructor(
    @Inject(JOB_QUEUE) private readonly jobQueue: JobQueue,
    @Inject(PrismaClient) private readonly prisma: PrismaClient,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    this.jobQueue.process('play-events-retention', () =>
      deleteOldPlayEvents(this.prisma, new Date()),
    );
    await this.jobQueue.schedule(
      'play-events-retention',
      { version: 1 },
      nightlyAt0330Utc,
      'play-events-retention',
    );
  }
}
