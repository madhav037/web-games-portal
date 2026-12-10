import { Module } from '@nestjs/common';
import { jobQueueProvider } from '../../common/job-queue.js';
import { RateLimiter } from '../../common/rate-limiter.js';
import { redisProvider } from '../../common/redis.js';
import { SameSiteWriteGuard } from '../../common/same-site-write.guard.js';
import { EventsController } from './events.controller.js';
import { EventsService } from './events.service.js';

@Module({
  controllers: [EventsController],
  providers: [EventsService, RateLimiter, SameSiteWriteGuard, redisProvider, jobQueueProvider],
})
export class EventsModule {}
