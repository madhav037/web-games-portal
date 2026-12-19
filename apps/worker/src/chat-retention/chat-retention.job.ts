import { Inject, Injectable, type OnApplicationBootstrap } from '@nestjs/common';
import { PrismaClient } from '@wgp/db';
import type { JobQueue } from '@wgp/jobs';
import { JOB_QUEUE } from '../common/tokens.js';
import { deleteOldChat } from './delete-old-chat.js';

const nightlyAt0400Utc = '0 4 * * *';

@Injectable()
export class ChatRetentionJob implements OnApplicationBootstrap {
  constructor(
    @Inject(JOB_QUEUE) private readonly jobQueue: JobQueue,
    @Inject(PrismaClient) private readonly prisma: PrismaClient,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    this.jobQueue.process('chat-retention', () => deleteOldChat(this.prisma, new Date()));
    await this.jobQueue.schedule(
      'chat-retention',
      { version: 1 },
      nightlyAt0400Utc,
      'chat-retention',
    );
  }
}
