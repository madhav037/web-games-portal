import { PostgreSqlContainer, type StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import { RedisContainer, type StartedRedisContainer } from '@testcontainers/redis';
import { applyMigrations, createPrismaClient, type PrismaClient } from '@wgp/db';
import { Redis } from 'ioredis';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { PLAYGAMA, playgamaAdapter } from '../src/feed-sync/playgama-source.js';
import { syncFeed } from '../src/feed-sync/sync-feed.js';
import { rollUpRoomStats } from '../src/site-stats-rollup/roll-up-room-stats.js';
import playgamaSample from './fixtures/playgama-sample.json' with { type: 'json' };

const dayMs = 24 * 60 * 60 * 1000;
const now = new Date('2026-12-22T00:03:00.000Z');
const day = (daysAgo: number, from = now) =>
  new Date(from.getTime() - daysAgo * dayMs).toISOString().slice(0, 10);
const at = (date: string, time: string) => new Date(`${date}T${time}Z`);

describe('the site-stats-rollup room, message and Voice numbers', () => {
  let postgres: StartedPostgreSqlContainer;
  let container: StartedRedisContainer;
  let redis: Redis;
  let prisma: PrismaClient;
  let gameId: string;
  let userId: string;
  let nextCode = 0;

  const freshCode = () =>
    String(nextCode++)
      .padStart(8, '0')
      .replace(/\d/g, (digit) => 'abcdefghjk'.charAt(Number(digit)));

  beforeAll(async () => {
    [postgres, container] = await Promise.all([
      new PostgreSqlContainer('postgres:18-alpine').start(),
      new RedisContainer('redis:8-alpine').start(),
    ]);
    const databaseUrl = postgres.getConnectionUri();
    applyMigrations(databaseUrl);
    prisma = createPrismaClient(databaseUrl);
    redis = new Redis(container.getConnectionUrl());
    await syncFeed(
      prisma,
      PLAYGAMA,
      playgamaAdapter(async () => playgamaSample),
    );
    gameId = (await prisma.game.findFirstOrThrow({ select: { id: true } })).id;
    userId = (
      await prisma.user.create({
        data: { email: 'mia@example.com', adultConfirmedAt: now, chatName: 'Mia' },
      })
    ).id;
  });

  afterAll(async () => {
    redis?.disconnect();
    await prisma?.$disconnect();
    await Promise.all([postgres?.stop(), container?.stop()]);
  });

  beforeEach(async () => {
    await prisma.$executeRaw`TRUNCATE rooms, site_stats_daily CASCADE`;
    await redis.flushall();
  });

  async function makeRoom(createdAt: Date, messages: { at: Date; hidden?: boolean }[] = []) {
    await prisma.room.create({
      data: {
        code: freshCode(),
        gameId,
        ownerUserId: userId,
        createdAt,
        members: { create: [{ userId }] },
        messages: {
          create: messages.map((message, index) => ({
            userId,
            body: `message ${index}`,
            createdAt: message.at,
            hiddenAt: message.hidden ? message.at : null,
          })),
        },
      },
    });
  }

  async function voice(date: string, joins: number, seconds: number) {
    await redis.set(`stats:voice-joins:${date}`, joins);
    await redis.set(`stats:voice-seconds:${date}`, seconds);
  }

  const rows = async () =>
    (
      await prisma.siteStatsDaily.findMany({
        orderBy: { date: 'asc' },
        select: {
          date: true,
          roomsCreated: true,
          messagesSent: true,
          voiceJoins: true,
          voiceMinutes: true,
        },
      })
    ).map(({ date, roomsCreated, messagesSent, voiceJoins, voiceMinutes }) => ({
      date: date.toISOString().slice(0, 10),
      roomsCreated: roomsCreated === null ? null : Number(roomsCreated),
      messagesSent: messagesSent === null ? null : Number(messagesSent),
      voiceJoins: voiceJoins === null ? null : Number(voiceJoins),
      voiceMinutes: voiceMinutes === null ? null : Number(voiceMinutes),
    }));

  it("writes today's and yesterday's rooms, messages (hidden ones included) and Voice joins and minutes, by UTC day", async () => {
    await makeRoom(at(day(1), '00:00:00'), [
      { at: at(day(1), '00:00:01') },
      { at: at(day(1), '23:59:59'), hidden: true },
      { at: at(day(0), '00:00:00') },
    ]);
    await makeRoom(at(day(1), '23:59:59.999'));
    await makeRoom(at(day(0), '00:01:00'), [{ at: at(day(0), '00:02:00') }]);
    await makeRoom(at(day(2), '23:59:59.999'), [{ at: at(day(2), '23:00:00') }]);
    await voice(day(1), 7, 619);
    await voice(day(0), 2, 59);
    await voice(day(2), 99, 9_999);

    await rollUpRoomStats(prisma, redis, now);

    expect(await rows()).toEqual([
      { date: day(1), roomsCreated: 2, messagesSent: 2, voiceJoins: 7, voiceMinutes: 10 },
      { date: day(0), roomsCreated: 1, messagesSent: 2, voiceJoins: 2, voiceMinutes: 0 },
    ]);
  });

  it('writes 0 for a day with no rooms, messages or Voice, and a second run changes nothing', async () => {
    await rollUpRoomStats(prisma, redis, now);
    const first = await prisma.siteStatsDaily.findMany({ orderBy: { date: 'asc' } });
    await rollUpRoomStats(prisma, redis, now);

    expect(await rows()).toEqual([
      { date: day(1), roomsCreated: 0, messagesSent: 0, voiceJoins: 0, voiceMinutes: 0 },
      { date: day(0), roomsCreated: 0, messagesSent: 0, voiceJoins: 0, voiceMinutes: 0 },
    ]);
    expect(await prisma.siteStatsDaily.findMany({ orderBy: { date: 'asc' } })).toEqual(first);
  });

  it('keeps the measured Plays of the same day', async () => {
    await prisma.siteStatsDaily.create({ data: { date: new Date(day(0)), plays: 5, minutes: 6 } });
    await makeRoom(at(day(0), '00:01:00'));

    await rollUpRoomStats(prisma, redis, now);

    const today = await prisma.siteStatsDaily.findUniqueOrThrow({
      where: { date: new Date(day(0)) },
    });
    expect([today.plays, today.minutes, today.roomsCreated]).toEqual([5n, 6n, 1n]);
  });

  it("keeps yesterday's counted messages and Voice when an Account deletion removes the messages and Redis loses its counters", async () => {
    await makeRoom(at(day(1), '10:00:00'), [
      { at: at(day(1), '10:01:00') },
      { at: at(day(1), '10:02:00') },
    ]);
    await voice(day(1), 3, 180);
    await voice(day(0), 1, 60);
    await rollUpRoomStats(prisma, redis, now);

    await prisma.chatMessage.deleteMany({});
    await redis.flushall();
    await voice(day(0), 1, 30);
    await rollUpRoomStats(prisma, redis, now);

    expect(await rows()).toEqual([
      { date: day(1), roomsCreated: 1, messagesSent: 2, voiceJoins: 3, voiceMinutes: 3 },
      { date: day(0), roomsCreated: 0, messagesSent: 0, voiceJoins: 1, voiceMinutes: 1 },
    ]);
  });

  it('keeps a day older than yesterday as counted after its rooms and messages are deleted and its counters expire', async () => {
    await makeRoom(at(day(1), '10:00:00'), [{ at: at(day(1), '10:01:00') }]);
    await voice(day(1), 3, 180);
    await rollUpRoomStats(prisma, redis, now);

    await prisma.$executeRaw`TRUNCATE rooms CASCADE`;
    await redis.flushall();
    await rollUpRoomStats(prisma, redis, new Date(now.getTime() + 2 * dayMs));

    expect((await rows()).find(({ date }) => date === day(1))).toEqual({
      date: day(1),
      roomsCreated: 1,
      messagesSent: 1,
      voiceJoins: 3,
      voiceMinutes: 3,
    });
  });
});
