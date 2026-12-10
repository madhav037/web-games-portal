import { Injectable, Logger, type OnModuleDestroy } from '@nestjs/common';
import { BullMqJobQueue } from '@wgp/jobs';
import { Env } from '../../common/env.js';

@Injectable()
export class CachePurgeQueue implements OnModuleDestroy {
  private readonly logger = new Logger('CachePurgeQueue');
  private readonly queue: BullMqJobQueue;

  constructor(env: Env) {
    this.queue = new BullMqJobQueue(env.REDIS_URL, (error) => this.logger.warn(error.message));
  }

  async purge(gameSlug: string): Promise<void> {
    await this.queue.add('cache-purge', { version: 1, gameSlugs: [gameSlug] });
  }

  async onModuleDestroy(): Promise<void> {
    await this.queue.close();
  }
}
