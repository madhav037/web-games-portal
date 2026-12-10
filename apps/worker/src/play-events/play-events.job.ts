import { Inject, Injectable, type OnApplicationBootstrap } from '@nestjs/common';
import { PrismaClient } from '@wgp/db';
import type { JobQueue } from '@wgp/jobs';
import { JOB_QUEUE } from '../common/tokens.js';
import { insertPlayEvents } from './insert-play-events.js';

@Injectable()
export class PlayEventsJob implements OnApplicationBootstrap {
  constructor(
    @Inject(JOB_QUEUE) private readonly jobQueue: JobQueue,
    @Inject(PrismaClient) private readonly prisma: PrismaClient,
  ) {}

  onApplicationBootstrap(): void {
    this.jobQueue.process('play-events', (payload) => insertPlayEvents(this.prisma, payload));
  }
}
