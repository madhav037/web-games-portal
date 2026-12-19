import { Injectable } from '@nestjs/common';
import { Redis } from 'ioredis';
import { Clock } from '../../common/clock.js';

export const seatSeconds = 45;

const seatKey = (roomId: string) => `room:${roomId}:voice`;

@Injectable()
export class VoiceSeats {
  constructor(
    private readonly redis: Redis,
    private readonly clock: Clock,
  ) {}

  async take(roomId: string, userId: string): Promise<string[]> {
    const key = seatKey(roomId);
    const now = this.clock.now().getTime();
    const results = await this.redis
      .multi()
      .zremrangebyscore(key, '-inf', now)
      .zadd(key, now + seatSeconds * 1000, userId)
      .zrange(key, 0, -1)
      .pexpire(key, seatSeconds * 1000)
      .exec();
    const seated = (results?.[2]?.[1] ?? []) as string[];
    return seated.filter((member) => member !== userId);
  }

  async renew(roomId: string, userId: string): Promise<boolean> {
    const key = seatKey(roomId);
    const now = this.clock.now().getTime();
    const expiry = await this.redis.zscore(key, userId);
    if (expiry === null || Number(expiry) <= now) return false;
    await this.redis
      .multi()
      .zadd(key, 'XX', now + seatSeconds * 1000, userId)
      .pexpire(key, seatSeconds * 1000)
      .exec();
    return true;
  }

  async release(roomId: string, userId: string): Promise<boolean> {
    return (await this.redis.zrem(seatKey(roomId), userId)) > 0;
  }

  seated(roomId: string): Promise<string[]> {
    return this.redis.zrangebyscore(seatKey(roomId), `(${this.clock.now().getTime()}`, '+inf');
  }
}
