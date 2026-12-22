import { Injectable, Logger } from '@nestjs/common';
import { Redis } from 'ioredis';
import { Clock } from '../../common/clock.js';

export const seatSeconds = 45;
export const voiceCapacity = 4;

const statsSeconds = 3 * 24 * 60 * 60;

const seatKey = (roomId: string) => `room:${roomId}:voice`;
const utcDate = (time: number) => new Date(time).toISOString().slice(0, 10);
const joinsKey = (time: number) => `stats:voice-joins:${utcDate(time)}`;
const secondsKey = (time: number) => `stats:voice-seconds:${utcDate(time)}`;

const heldSeconds = (expiry: number, now: number) =>
  Math.floor(Math.min(Math.max(now - (expiry - seatSeconds * 1000), 0), seatSeconds * 1000) / 1000);

const takeScript = `
redis.call('ZREMRANGEBYSCORE', KEYS[1], '-inf', ARGV[1])
local seated = redis.call('ZSCORE', KEYS[1], ARGV[3])
if not seated and redis.call('ZCARD', KEYS[1]) >= tonumber(ARGV[4]) then
  return false
end
redis.call('ZADD', KEYS[1], ARGV[2], ARGV[3])
redis.call('PEXPIRE', KEYS[1], ARGV[5])
local counted = 1
if not seated then
  local added = redis.pcall('INCR', KEYS[2])
  if type(added) == 'table' and added.err then
    counted = 0
  else
    redis.call('EXPIRE', KEYS[2], ARGV[6])
  end
end
return {redis.call('ZRANGE', KEYS[1], 0, -1), counted}
`;

const releaseScript = `
local expiry = redis.call('ZSCORE', KEYS[1], ARGV[1])
if not expiry then
  return {0, 1}
end
redis.call('ZREM', KEYS[1], ARGV[1])
local held = math.floor(math.min(math.max(tonumber(ARGV[2]) - (tonumber(expiry) - tonumber(ARGV[3])), 0), tonumber(ARGV[3])) / 1000)
local added = redis.pcall('INCRBY', KEYS[2], held)
if type(added) == 'table' and added.err then
  return {1, 0}
end
redis.call('EXPIRE', KEYS[2], ARGV[4])
return {1, 1}
`;

@Injectable()
export class VoiceSeats {
  private readonly logger = new Logger('Voice');

  constructor(
    private readonly redis: Redis,
    private readonly clock: Clock,
  ) {}

  async take(roomId: string, userId: string): Promise<string[] | null> {
    const now = this.clock.now().getTime();
    const taken = (await this.redis.eval(
      takeScript,
      2,
      seatKey(roomId),
      joinsKey(now),
      now,
      now + seatSeconds * 1000,
      userId,
      voiceCapacity,
      seatSeconds * 1000,
      statsSeconds,
    )) as [string[], number] | null;
    if (!taken) return null;
    const [seated, counted] = taken;
    if (counted !== 1) this.statsFailed();
    return seated.filter((member) => member !== userId);
  }

  async renew(roomId: string, userId: string): Promise<boolean> {
    const key = seatKey(roomId);
    const now = this.clock.now().getTime();
    const expiry = await this.redis.zscore(key, userId);
    if (expiry === null || Number(expiry) <= now) return false;
    const results = await this.redis
      .multi()
      .zadd(key, 'XX', now + seatSeconds * 1000, userId)
      .pexpire(key, seatSeconds * 1000)
      .incrby(secondsKey(now), heldSeconds(Number(expiry), now))
      .expire(secondsKey(now), statsSeconds)
      .exec();
    if (results?.[2]?.[0]) this.statsFailed();
    return true;
  }

  async release(roomId: string, userId: string): Promise<boolean> {
    const now = this.clock.now().getTime();
    const [released, counted] = (await this.redis.eval(
      releaseScript,
      2,
      seatKey(roomId),
      secondsKey(now),
      userId,
      now,
      seatSeconds * 1000,
      statsSeconds,
    )) as [number, number];
    if (counted !== 1) this.statsFailed();
    return released === 1;
  }

  private statsFailed(): void {
    this.logger.warn({ event: 'voice-stats-failed' });
  }

  seated(roomId: string): Promise<string[]> {
    return this.redis.zrangebyscore(seatKey(roomId), `(${this.clock.now().getTime()}`, '+inf');
  }
}
