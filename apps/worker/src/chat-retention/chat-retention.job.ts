import { Inject, Injectable, type OnApplicationBootstrap } from '@nestjs/common';
import { PrismaClient } from '@wgp/db';
import type { JobQueue } from '@wgp/jobs';
import type { Redis } from 'ioredis';
import { JOB_QUEUE, REDIS } from '../common/tokens.js';
import { deleteOldChat } from './delete-old-chat.js';
import { endClosedRooms } from './end-closed-rooms.js';

const nightlyAt0400Utc = '0 4 * * *';

@Injectable()
export class ChatRetentionJob implements OnApplicationBootstrap {
  constructor(
    @Inject(JOB_QUEUE) private readonly jobQueue: JobQueue,
    @Inject(PrismaClient) private readonly prisma: PrismaClient,
    @Inject(REDIS) private readonly redis: Redis,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    this.jobQueue.process('chat-retention', async () => {
      const now = new Date();
      await endClosedRooms(this.redis, await deleteOldChat(this.prisma, now), now);
    });
    await this.jobQueue.schedule(
      'chat-retention',
      { version: 1 },
      nightlyAt0400Utc,
      'chat-retention',
    );
  }
}
