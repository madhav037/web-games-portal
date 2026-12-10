import { Injectable, type OnModuleDestroy } from '@nestjs/common';
import { Redis } from 'ioredis';
import { AppError } from './errors.js';

export interface RateLimit {
  name: string;
  max: number;
  windowSeconds: number;
}

@Injectable()
export class RateLimiter implements OnModuleDestroy {
  constructor(private readonly redis: Redis) {}

  async hit({ name, max, windowSeconds }: RateLimit, subject: string): Promise<void> {
    const key = `rate:${name}:${subject}`;
    const [[, count]] = (await this.redis
      .multi()
      .incr(key)
      .expire(key, windowSeconds, 'NX')
      .exec()) as [[Error | null, number], unknown];
    if (count > max) throw new AppError('RATE_LIMITED', 'Too many requests, try again later');
  }

  onModuleDestroy(): void {
    this.redis.disconnect();
  }
}
