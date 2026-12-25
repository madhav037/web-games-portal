import { Inject, Injectable, type OnApplicationBootstrap } from '@nestjs/common';
import { PrismaClient } from '@wgp/db';
import type { JobQueue } from '@wgp/jobs';
import type { Redis } from 'ioredis';
import { JOB_QUEUE, REDIS } from '../common/tokens.js';
import { markLateDay } from '../stats-rollup/unsettled-days.js';
import { insertPlayEvents } from './insert-play-events.js';

@Injectable()
export class PlayEventsJob implements OnApplicationBootstrap {
  constructor(
    @Inject(JOB_QUEUE) private readonly jobQueue: JobQueue,
    @Inject(PrismaClient) private readonly prisma: PrismaClient,
    @Inject(REDIS) private readonly redis: Redis,
  ) {}

  onApplicationBootstrap(): void {
    this.jobQueue.process('play-events', async (payload) => {
      await insertPlayEvents(this.prisma, payload);
      await markLateDay(this.redis, new Date(payload.receivedAt), new Date());
    });
  }
}
