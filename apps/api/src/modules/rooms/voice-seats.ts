import { Injectable } from '@nestjs/common';
import { Redis } from 'ioredis';
import { Clock } from '../../common/clock.js';

export const seatSeconds = 45;
export const voiceCapacity = 4;

const seatKey = (roomId: string) => `room:${roomId}:voice`;

const takeScript = `
redis.call('ZREMRANGEBYSCORE', KEYS[1], '-inf', ARGV[1])
if not redis.call('ZSCORE', KEYS[1], ARGV[3]) and redis.call('ZCARD', KEYS[1]) >= tonumber(ARGV[4]) then
  return false
end
redis.call('ZADD', KEYS[1], ARGV[2], ARGV[3])
redis.call('PEXPIRE', KEYS[1], ARGV[5])
return redis.call('ZRANGE', KEYS[1], 0, -1)
`;

@Injectable()
export class VoiceSeats {
  constructor(
    private readonly redis: Redis,
    private readonly clock: Clock,
  ) {}

  async take(roomId: string, userId: string): Promise<string[] | null> {
    const now = this.clock.now().getTime();
    const seated = (await this.redis.eval(
      takeScript,
      1,
      seatKey(roomId),
      now,
      now + seatSeconds * 1000,
      userId,
      voiceCapacity,
      seatSeconds * 1000,
    )) as string[] | null;
    return seated?.filter((member) => member !== userId) ?? null;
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
