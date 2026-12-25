import { Injectable, Logger } from '@nestjs/common';
import { Redis } from 'ioredis';
import { Clock } from '../../common/clock.js';

export const seatSeconds = 45;
export const voiceCapacity = 4;

const statsSeconds = 3 * 24 * 60 * 60;

const seatKey = (roomId: string) => `room:${roomId}:voice`;
const callKey = (userId: string) => `rooms:voice-call:${userId}`;
const callValue = (roomId: string, callId: string) => `${seatKey(roomId)}:${callId}`;

function parseCall(value: string): VoiceCallRef | undefined {
  const [, roomId, , callId] = value.split(':');
  return roomId && callId ? { roomId, callId } : undefined;
}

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
local counted = 1
local function count(key, amount)
  local added = redis.pcall('INCRBY', key, amount)
  if type(added) == 'table' and added.err then
    counted = 0
  else
    redis.call('EXPIRE', key, ARGV[6])
  end
end
local replaced = redis.call('GET', KEYS[4])
if replaced == ARGV[7] then
  replaced = false
end
local replacedSeat = replaced and string.match(replaced, '^(.*):')
if replacedSeat and replacedSeat ~= KEYS[1] then
  local left = redis.call('ZSCORE', replacedSeat, ARGV[3])
  if left then
    redis.call('ZREM', replacedSeat, ARGV[3])
    count(KEYS[3], ${heldSeconds('left', 'ARGV[1]', 'ARGV[5]')})
  end
end
redis.call('ZADD', KEYS[1], ARGV[2], ARGV[3])
redis.call('PEXPIRE', KEYS[1], ARGV[5])
redis.call('SET', KEYS[4], ARGV[7], 'PX', ARGV[5])
if seated then
  count(KEYS[3], ${heldSeconds('seated', 'ARGV[1]', 'ARGV[5]')})
else
  count(KEYS[2], 1)
end
return {redis.call('ZRANGE', KEYS[1], 0, -1), counted, replaced}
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
local call = redis.call('GET', KEYS[3])
if call and call ~= ARGV[5] then
  return {2, 1}
end
local expiry = redis.call('ZSCORE', KEYS[1], ARGV[1])
if not expiry or tonumber(expiry) <= tonumber(ARGV[2]) then
  return {0, 1}
end
redis.call('ZADD', KEYS[1], 'XX', tonumber(ARGV[2]) + tonumber(ARGV[3]), ARGV[1])
redis.call('PEXPIRE', KEYS[1], ARGV[3])
redis.call('SET', KEYS[3], ARGV[5], 'PX', ARGV[3])
${addHeldSeconds}`;

const releaseScript = `
local call = redis.call('GET', KEYS[3])
if ARGV[5] ~= '' and call and call ~= ARGV[5] then
  return {0, 1}
end
local expiry = redis.call('ZSCORE', KEYS[1], ARGV[1])
if not expiry then
  return {0, 1}
end
redis.call('ZREM', KEYS[1], ARGV[1])
if call and string.match(call, '^(.*):') == KEYS[1] then
  redis.call('DEL', KEYS[3])
end
${addHeldSeconds}`;

const renewals = ['gone', 'renewed', 'moved'] as const;

export interface VoiceCallRef {
  roomId: string;
  callId: string;
}

export interface TakenSeat {
  seated: string[];
  replaced?: VoiceCallRef;
}

@Injectable()
export class VoiceSeats {
  private readonly logger = new Logger('Voice');

  constructor(
    private readonly redis: Redis,
    private readonly clock: Clock,
  ) {}

  async take(roomId: string, userId: string, callId: string): Promise<TakenSeat | null> {
    const now = this.clock.now().getTime();
    const taken = (await this.redis.eval(
      takeScript,
      4,
      seatKey(roomId),
      joinsKey(now),
      secondsKey(now),
      callKey(userId),
      now,
      now + seatSeconds * 1000,
      userId,
      voiceCapacity,
      seatSeconds * 1000,
      statsSeconds,
      callValue(roomId, callId),
    )) as [string[], number, string | null] | null;
    if (!taken) return null;
    const [seated, counted, replaced] = taken;
    if (counted !== 1) this.statsFailed();
    return {
      seated: seated.filter((member) => member !== userId),
      replaced: replaced ? parseCall(replaced) : undefined,
    };
  }

  async renew(roomId: string, userId: string, callId: string): Promise<(typeof renewals)[number]> {
    return renewals[await this.endInterval(renewScript, roomId, userId, callId)] ?? 'gone';
  }

  async release(roomId: string, userId: string, callId?: string): Promise<boolean> {
    return (await this.endInterval(releaseScript, roomId, userId, callId)) === 1;
  }

  private async endInterval(
    script: string,
    roomId: string,
    userId: string,
    callId?: string,
  ): Promise<number> {
    const now = this.clock.now().getTime();
    const [done, counted] = (await this.redis.eval(
      script,
      3,
      seatKey(roomId),
      secondsKey(now),
      callKey(userId),
      userId,
      now,
      seatSeconds * 1000,
      statsSeconds,
      callId ? callValue(roomId, callId) : '',
    )) as [number, number];
    if (counted !== 1) this.statsFailed();
    return done;
  }

  private statsFailed(): void {
    this.logger.warn({ event: 'voice-stats-failed' });
  }

  seated(roomId: string): Promise<string[]> {
    return this.redis.zrangebyscore(seatKey(roomId), `(${this.clock.now().getTime()}`, '+inf');
  }
}
