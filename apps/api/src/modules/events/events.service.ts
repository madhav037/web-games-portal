import { Inject, Injectable, Logger, type OnModuleDestroy } from '@nestjs/common';
import type { JobQueue } from '@wgp/jobs';
import { AppError } from '../../common/errors.js';
import { JOB_QUEUE } from '../../common/job-queue.js';
import { RateLimiter } from '../../common/rate-limiter.js';
import type { PlayEventBatchBody } from './play-event.dto.js';

const eventsPerViewLimit = { name: 'events-view', max: 30, windowSeconds: 60 };
const eventsPerIpLimit = { name: 'events', max: 600, windowSeconds: 60 };

@Injectable()
export class EventsService implements OnModuleDestroy {
  private readonly logger = new Logger('Events');

  constructor(
    @Inject(JOB_QUEUE) private readonly jobQueue: JobQueue,
    private readonly rateLimiter: RateLimiter,
  ) {}

  async accept({ events }: PlayEventBatchBody, clientIp: string): Promise<void> {
    const receivedAt = new Date().toISOString();
    try {
      for (const viewId of new Set(events.map((event) => event.viewId.toLowerCase()))) {
        await this.rateLimiter.hit(eventsPerViewLimit, viewId);
      }
      await this.rateLimiter.hit(eventsPerIpLimit, clientIp);
      await this.jobQueue.add('play-events', {
        version: 1,
        receivedAt,
        events: events.map(({ type, gameSlug, viewId, seq, durationMs, source }) => ({
          type,
          gameSlug,
          viewId,
          seq,
          ...(durationMs === undefined ? {} : { durationMs }),
          ...(source === undefined ? {} : { source }),
        })),
      });
    } catch (error) {
      if (error instanceof AppError) throw error;
      this.logger.warn(
        `Play events dropped: ${error instanceof Error ? error.message : String(error)}`,
      );
      throw new AppError('SERVICE_UNAVAILABLE', 'Service unavailable');
    }
    this.logger.log(`Queued ${events.length} play events`);
  }

  async onModuleDestroy(): Promise<void> {
    await this.jobQueue.close();
  }
}
