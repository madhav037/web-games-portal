import { Logger } from '@nestjs/common';
import { RedisContainer, type StartedRedisContainer } from '@testcontainers/redis';
import { JsonLogger } from '@wgp/observability';
import { captureLogs } from '@wgp/observability/testing';
import { Redis } from 'ioredis';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { VoiceSeats } from '../src/modules/rooms/voice-seats.js';
import { TestClock } from './test-clock.js';

const joinsKey = 'stats:voice-joins:2026-12-10';
const secondsKey = 'stats:voice-seconds:2026-12-10';
const threeDays = 3 * 24 * 60 * 60;

describe('Voice use day counters', () => {
  let container: StartedRedisContainer;
  let redis: Redis;
  let clock: TestClock;
  let seats: VoiceSeats;

  beforeAll(async () => {
    container = await new RedisContainer('redis:8-alpine').start();
    redis = new Redis(container.getConnectionUrl());
    Logger.overrideLogger(new JsonLogger());
  });

  afterAll(async () => {
    redis?.disconnect();
    await container?.stop();
  });

  beforeEach(async () => {
    await redis.flushall();
    clock = new TestClock();
    seats = new VoiceSeats(redis, clock);
  });

  const counter = async (key: string) => Number((await redis.get(key)) ?? 0);

  it('adds one Voice join for a newly taken seat and nothing for a repeat take', async () => {
    await seats.take('room-a', 'ada', 'tab-1');
    await seats.take('room-a', 'ada', 'tab-1');
    await seats.take('room-a', 'leo', 'tab-1');
    await seats.take('room-b', 'ada', 'tab-1');

    expect(await counter(joinsKey)).toBe(3);
  });

  it('counts a seat taken again after it expired as a new join', async () => {
    await seats.take('room-a', 'ada', 'tab-1');
    clock.advance(46_000);
    await seats.take('room-a', 'ada', 'tab-1');

    expect(await counter(joinsKey)).toBe(2);
  });

  it('adds the seconds held since the last renew on a renew and a release', async () => {
    await seats.take('room-a', 'ada', 'tab-1');
    clock.advance(20_000);
    expect(await seats.renew('room-a', 'ada', 'tab-1')).toBe('renewed');
    expect(await counter(secondsKey)).toBe(20);

    clock.advance(30_500);
    expect(await seats.release('room-a', 'ada')).toBe(true);
    expect(await counter(secondsKey)).toBe(50);

    expect(await seats.release('room-a', 'ada')).toBe(false);
    expect(await counter(secondsKey)).toBe(50);
  });

  it('adds the held seconds once when two renewals, or a renew and a release run, at the same time', async () => {
    await seats.take('room-a', 'ada', 'tab-1');
    clock.advance(20_000);
    expect(
      await Promise.all([
        seats.renew('room-a', 'ada', 'tab-1'),
        seats.renew('room-a', 'ada', 'tab-1'),
      ]),
    ).toEqual(['renewed', 'renewed']);
    expect(await counter(secondsKey)).toBe(20);

    clock.advance(20_000);
    await Promise.all([seats.renew('room-a', 'ada', 'tab-1'), seats.release('room-a', 'ada')]);
    expect(await counter(secondsKey)).toBe(40);
    expect(await seats.seated('room-a')).toEqual([]);
  });

  it('keeps the seconds held before a repeat take, as when a second tab or a reconnect joins again', async () => {
    await seats.take('room-a', 'ada', 'tab-1');
    clock.advance(15_000);
    await seats.take('room-a', 'ada', 'tab-2');
    clock.advance(20_000);
    await seats.renew('room-a', 'ada', 'tab-2');

    expect(await counter(secondsKey)).toBe(35);
    expect(await counter(joinsKey)).toBe(1);
  });

  it('adds the seconds held in the first room when a second tab moves Voice to another room', async () => {
    await seats.take('room-a', 'ada', 'tab-1');
    clock.advance(15_000);
    expect(await seats.take('room-b', 'ada', 'tab-2')).toEqual({
      seated: [],
      replaced: { roomId: 'room-a', callId: 'tab-1' },
    });

    expect(await seats.seated('room-a')).toEqual([]);
    expect(await counter(secondsKey)).toBe(15);
    expect(await counter(joinsKey)).toBe(2);
  });

  it('caps the seconds added at the 45-second seat', async () => {
    await seats.take('room-a', 'ada', 'tab-1');
    clock.advance(10 * 60_000);
    await seats.release('room-a', 'ada');

    expect(await counter(secondsKey)).toBe(45);
  });

  it('files the counters under the UTC date and lets them expire within 3 days', async () => {
    clock.current = new Date('2026-12-10T23:59:50Z');
    await seats.take('room-a', 'ada', 'tab-1');
    clock.advance(20_000);
    await seats.renew('room-a', 'ada', 'tab-1');

    expect(await counter(joinsKey)).toBe(1);
    expect(await counter('stats:voice-seconds:2026-12-11')).toBe(20);
    for (const key of [joinsKey, 'stats:voice-seconds:2026-12-11']) {
      const ttl = await redis.ttl(key);
      expect(ttl).toBeGreaterThan(0);
      expect(ttl).toBeLessThanOrEqual(threeDays);
    }
  });

  it('stores no Account or room ID in the counters', async () => {
    await seats.take('room-a', 'ada', 'tab-1');
    clock.advance(5_000);
    await seats.release('room-a', 'ada');

    expect((await redis.keys('stats:*')).sort()).toEqual([joinsKey, secondsKey]);
    for (const key of [joinsKey, secondsKey]) expect(await redis.type(key)).toBe('string');
  });

  it('keeps the Voice call working and logs voice-stats-failed when a counter errors', async () => {
    await redis.set(joinsKey, 'not-a-number');
    await redis.set(secondsKey, 'not-a-number');

    const lines = await captureLogs(async () => {
      expect(await seats.take('room-a', 'leo', 'tab-1')).toEqual({ seated: [] });
      expect(await seats.take('room-a', 'ada', 'tab-1')).toEqual({ seated: ['leo'] });
      clock.advance(10_000);
      expect(await seats.renew('room-a', 'ada', 'tab-1')).toBe('renewed');
      clock.advance(10_000);
      expect(await seats.release('room-a', 'ada')).toBe(true);
    });

    expect(await seats.seated('room-a')).toEqual(['leo']);
    const failures = lines.filter((line) => line.event === 'voice-stats-failed');
    expect(failures).toHaveLength(4);
    expect(JSON.stringify(failures)).not.toMatch(/ada|leo|room-a/);
  });
});
