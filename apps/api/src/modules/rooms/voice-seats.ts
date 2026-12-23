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

const heldSeconds = (expiry: string, now: string, seat: string) =>
  `math.floor(math.min(math.max(tonumber(${now}) - (tonumber(${expiry}) - tonumber(${seat})), 0), tonumber(${seat})) / 1000)`;

const takeScript = `
redis.call('ZREMRANGEBYSCORE', KEYS[1], '-inf', ARGV[1])
local seated = redis.call('ZSCORE', KEYS[1], ARGV[3])
if not seated and redis.call('ZCARD', KEYS[1]) >= tonumber(ARGV[4]) then
  return false
end
redis.call('ZADD', KEYS[1], ARGV[2], ARGV[3])
redis.call('PEXPIRE', KEYS[1], ARGV[5])
local added
if seated then
  added = redis.pcall('INCRBY', KEYS[3], ${heldSeconds('seated', 'ARGV[1]', 'ARGV[5]')})
else
  added = redis.pcall('INCR', KEYS[2])
end
local counted = 1
if type(added) == 'table' and added.err then
  counted = 0
else
  redis.call('EXPIRE', seated and KEYS[3] or KEYS[2], ARGV[6])
end
return {redis.call('ZRANGE', KEYS[1], 0, -1), counted}
`;

const addHeldSeconds = `
local held = ${heldSeconds('expiry', 'ARGV[2]', 'ARGV[3]')}
local added = redis.pcall('INCRBY', KEYS[2], held)
if type(added) == 'table' and added.err then
  return {1, 0}
end
redis.call('EXPIRE', KEYS[2], ARGV[4])
return {1, 1}
`;

const renewScript = `
local expiry = redis.call('ZSCORE', KEYS[1], ARGV[1])
if not expiry or tonumber(expiry) <= tonumber(ARGV[2]) then
  return {0, 1}
end
redis.call('ZADD', KEYS[1], 'XX', tonumber(ARGV[2]) + tonumber(ARGV[3]), ARGV[1])
redis.call('PEXPIRE', KEYS[1], ARGV[3])
${addHeldSeconds}`;

const releaseScript = `
local expiry = redis.call('ZSCORE', KEYS[1], ARGV[1])
if not expiry then
  return {0, 1}
end
redis.call('ZREM', KEYS[1], ARGV[1])
${addHeldSeconds}`;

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
      3,
      seatKey(roomId),
      joinsKey(now),
      secondsKey(now),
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
    return this.endInterval(renewScript, roomId, userId);
  }

  async release(roomId: string, userId: string): Promise<boolean> {
    return this.endInterval(releaseScript, roomId, userId);
  }

  private async endInterval(script: string, roomId: string, userId: string): Promise<boolean> {
    const now = this.clock.now().getTime();
    const [done, counted] = (await this.redis.eval(
      script,
      2,
      seatKey(roomId),
      secondsKey(now),
      userId,
      now,
      seatSeconds * 1000,
      statsSeconds,
    )) as [number, number];
    if (counted !== 1) this.statsFailed();
    return done === 1;
  }

  private statsFailed(): void {
    this.logger.warn({ event: 'voice-stats-failed' });
  }

  seated(roomId: string): Promise<string[]> {
    return this.redis.zrangebyscore(seatKey(roomId), `(${this.clock.now().getTime()}`, '+inf');
  }
}
