import { type AddressInfo, createServer } from 'node:net';
import type { INestApplicationContext } from '@nestjs/common';
import { PostgreSqlContainer, type StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import { RedisContainer, type StartedRedisContainer } from '@testcontainers/redis';
import { applyMigrations, createPrismaClient, type PrismaClient } from '@wgp/db';
import { BullMqJobQueue } from '@wgp/jobs';
import { Job, Queue, QueueEvents } from 'bullmq';
import { Redis } from 'ioredis';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { deleteOldChat } from '../src/chat-retention/delete-old-chat.js';
import { loadEnv } from '../src/common/env.js';
import { PLAYGAMA, playgamaAdapter } from '../src/feed-sync/playgama-source.js';
import { syncFeed } from '../src/feed-sync/sync-feed.js';
import { queueJob } from '../src/queue-job.js';
import { createWorker } from '../src/worker.js';
import playgamaSample from './fixtures/playgama-sample.json' with { type: 'json' };

const dayMs = 24 * 60 * 60 * 1000;
const now = new Date('2026-06-01T04:00:00.000Z');
const daysAgo = (days: number, extraMs = 0) => new Date(now.getTime() - days * dayMs - extraMs);

describe('the chat-retention job', () => {
  let postgres: StartedPostgreSqlContainer;
  let redis: StartedRedisContainer;
  let worker: INestApplicationContext;
  let jobQueue: BullMqJobQueue;
  let prisma: PrismaClient;
  let queue: Queue;
  let events: QueueEvents;
  let metricsUrl: string;
  let gameId: string;
  let userIds: string[];
  let nextCode = 0;

  const freshCode = () =>
    String(nextCode++)
      .padStart(8, '0')
      .replace(/\d/g, (digit) => 'abcdefghjk'.charAt(Number(digit)));

  beforeAll(async () => {
    [postgres, redis] = await Promise.all([
      new PostgreSqlContainer('postgres:18-alpine').start(),
      new RedisContainer('redis:8-alpine').start(),
    ]);
    const databaseUrl = postgres.getConnectionUri();
    applyMigrations(databaseUrl);
    prisma = createPrismaClient(databaseUrl);
    await syncFeed(
      prisma,
      PLAYGAMA,
      playgamaAdapter(async () => playgamaSample),
    );
    gameId = (await prisma.game.findFirstOrThrow({ select: { id: true } })).id;
    userIds = await Promise.all(
      ['mia', 'leo'].map(
        async (name) =>
          (
            await prisma.user.create({
              data: { email: `${name}@example.com`, adultConfirmedAt: now, chatName: name },
            })
          ).id,
      ),
    );
    const port = await new Promise<number>((resolve) => {
      const probe = createServer().listen(0, '127.0.0.1', () => {
        const { port: free } = probe.address() as AddressInfo;
        probe.close(() => resolve(free));
      });
    });
    metricsUrl = `http://127.0.0.1:${port}/metrics`;
    worker = await createWorker(
      loadEnv({
        DATABASE_URL: databaseUrl,
        REDIS_URL: redis.getConnectionUrl(),
        METRICS_PORT: String(port),
      }),
    );
    jobQueue = new BullMqJobQueue(redis.getConnectionUrl(), () => undefined);
    const connection = { url: redis.getConnectionUrl() };
    queue = new Queue('chat-retention', { connection });
    events = new QueueEvents('chat-retention', { connection });
    await events.waitUntilReady();
  });

  afterAll(async () => {
    await worker?.close();
    await jobQueue?.close();
    await Promise.all([queue?.close(), events?.close()]);
    await prisma?.$disconnect();
    await Promise.all([postgres?.stop(), redis?.stop()]);
  });

  beforeEach(async () => {
    await prisma.$executeRaw`TRUNCATE rooms CASCADE`;
  });

  async function makeRoom(room: {
    createdAt: Date;
    lastMessageAt?: Date;
    closedAt?: Date;
    messages?: Date[];
  }): Promise<string> {
    const [owner, friend] = userIds as [string, string];
    const code = freshCode();
    await prisma.room.create({
      data: {
        code,
        gameId,
        ownerUserId: owner,
        createdAt: room.createdAt,
        lastMessageAt: room.lastMessageAt ?? null,
        closedAt: room.closedAt ?? null,
        members: { create: [{ userId: owner }, { userId: friend }] },
        messages: {
          create: (room.messages ?? []).map((createdAt, index) => ({
            userId: owner,
            body: `${code} message ${index}`,
            createdAt,
          })),
        },
      },
    });
    return code;
  }

  const snapshot = async () => ({
    rooms: await prisma.room.findMany({
      select: { code: true, closedAt: true, _count: { select: { members: true } } },
      orderBy: { code: 'asc' },
    }),
    messages: (
      await prisma.chatMessage.findMany({ select: { body: true }, orderBy: { body: 'asc' } })
    ).map(({ body }) => body),
  });

  const roomState = async (code: string) =>
    (await snapshot()).rooms.find((room) => room.code === code);

  it('deletes messages older than 30 days and old closed rooms, closes idle rooms, keeps recent data, and a second run changes nothing', async () => {
    const active = await makeRoom({
      createdAt: daysAgo(40),
      lastMessageAt: daysAgo(1),
      messages: [daysAgo(30, 60_000), daysAgo(30, -60_000), daysAgo(1)],
    });
    const idle = await makeRoom({
      createdAt: daysAgo(40),
      lastMessageAt: daysAgo(30, 60_000),
      messages: [daysAgo(30, 60_000)],
    });
    const silentOld = await makeRoom({ createdAt: daysAgo(31) });
    const silentNew = await makeRoom({ createdAt: daysAgo(2) });
    const closedLongAgo = await makeRoom({ createdAt: daysAgo(90), closedAt: daysAgo(31) });
    const closedRecently = await makeRoom({ createdAt: daysAgo(90), closedAt: daysAgo(29) });

    await deleteOldChat(prisma, now);
    const afterFirst = await snapshot();
    await deleteOldChat(prisma, now);

    expect(afterFirst.messages).toEqual([`${active} message 1`, `${active} message 2`]);
    expect(afterFirst.rooms.map(({ code }) => code).sort()).toEqual(
      [active, idle, silentOld, silentNew, closedRecently].sort(),
    );
    expect(afterFirst.rooms.every(({ _count }) => _count.members === 2)).toBe(true);
    expect(afterFirst.rooms.find(({ code }) => code === active)?.closedAt).toBeNull();
    expect(afterFirst.rooms.find(({ code }) => code === silentNew)?.closedAt).toBeNull();
    expect(afterFirst.rooms.find(({ code }) => code === idle)?.closedAt).toEqual(now);
    expect(afterFirst.rooms.find(({ code }) => code === silentOld)?.closedAt).toEqual(now);
    expect(afterFirst.rooms.find(({ code }) => code === closedRecently)?.closedAt).toEqual(
      daysAgo(29),
    );
    expect(await prisma.roomMember.count({ where: { room: { code: closedLongAgo } } })).toBe(0);
    expect(await snapshot()).toEqual(afterFirst);
  });

  it('deletes old messages in batches until none is left', async () => {
    const room = await makeRoom({
      createdAt: daysAgo(40),
      lastMessageAt: daysAgo(1),
      messages: [daysAgo(35), daysAgo(34), daysAgo(33), daysAgo(32), daysAgo(31), daysAgo(1)],
    });

    await deleteOldChat(prisma, now, 2);

    expect((await snapshot()).messages).toEqual([`${room} message 5`]);
  });

  it('deletes expired Friend links in batches, keeps open ones, and a second run changes nothing', async () => {
    const [owner] = userIds as [string];
    const expired = Array.from({ length: 5 }, freshCode);
    const open = freshCode();
    await prisma.friendLink.createMany({
      data: [
        ...expired.map((code) => ({ code, userId: owner, expiresAt: daysAgo(0, 1) })),
        { code: open, userId: owner, expiresAt: daysAgo(0, -1) },
      ],
    });
    const left = async () =>
      (await prisma.friendLink.findMany({ where: { code: { in: [...expired, open] } } })).map(
        ({ code }) => code,
      );

    await deleteOldChat(prisma, now, 2);
    const afterFirst = await left();
    await deleteOldChat(prisma, now, 2);

    expect(afterFirst).toEqual([open]);
    expect(await left()).toEqual(afterFirst);
  });

  describe('chat reports and strikes', () => {
    const evidence = [{ messageId: 'm1', memberId: 'u1', chatName: 'mia', body: 'hi' }];

    beforeEach(async () => {
      await prisma.chatReport.deleteMany();
      await prisma.chatStrike.deleteMany();
    });

    async function makeReport(report: {
      createdAt: Date;
      status?: 'open' | 'dismissed' | 'upheld';
      resolvedAt?: Date;
    }): Promise<string> {
      const [reporter, reported] = userIds as [string, string];
      const { id } = await prisma.chatReport.create({
        data: {
          reporterUserId: reporter,
          reportedUserId: reported,
          reason: 'spam',
          status: report.status ?? 'open',
          resolvedAt: report.resolvedAt ?? null,
          createdAt: report.createdAt,
          evidence,
        },
      });
      return id;
    }

    async function makeStrike(createdAt: Date): Promise<string> {
      const [admin, user] = userIds as [string, string];
      return (
        await prisma.chatStrike.create({ data: { userId: user, adminUserId: admin, createdAt } })
      ).id;
    }

    const reportsAndStrikes = async () => ({
      reports: Object.fromEntries(
        (await prisma.chatReport.findMany({ select: { id: true, evidence: true } })).map(
          ({ id, evidence: kept }) => [id, kept],
        ),
      ),
      strikes: (await prisma.chatStrike.findMany({ select: { id: true } }))
        .map(({ id }) => id)
        .sort(),
    });

    it('clears evidence 30 days after resolution, deletes reports 180 days after resolution and strikes older than 180 days, keeps open reports, and a second run changes nothing', async () => {
      const openOld = await makeReport({ createdAt: daysAgo(400) });
      const resolvedLongAgo = await makeReport({
        createdAt: daysAgo(40),
        status: 'dismissed',
        resolvedAt: daysAgo(30, 60_000),
      });
      const resolvedRecently = await makeReport({
        createdAt: daysAgo(40),
        status: 'upheld',
        resolvedAt: daysAgo(30, -60_000),
      });
      await makeReport({
        createdAt: daysAgo(300),
        status: 'upheld',
        resolvedAt: daysAgo(180, 60_000),
      });
      const resolvedNearlyOld = await makeReport({
        createdAt: daysAgo(300),
        status: 'dismissed',
        resolvedAt: daysAgo(180, -60_000),
      });
      await makeStrike(daysAgo(180, 60_000));
      const recentStrike = await makeStrike(daysAgo(180, -60_000));

      await deleteOldChat(prisma, now);
      const afterFirst = await reportsAndStrikes();
      await deleteOldChat(prisma, now);

      expect(afterFirst).toEqual({
        reports: {
          [openOld]: evidence,
          [resolvedLongAgo]: null,
          [resolvedRecently]: evidence,
          [resolvedNearlyOld]: null,
        },
        strikes: [recentStrike],
      });
      expect(await reportsAndStrikes()).toEqual(afterFirst);
    });

    it('works through reports and strikes in batches until none is left', async () => {
      for (let n = 0; n < 5; n += 1) {
        await makeReport({ createdAt: daysAgo(40), status: 'dismissed', resolvedAt: daysAgo(31) });
        await makeReport({ createdAt: daysAgo(200), status: 'upheld', resolvedAt: daysAgo(190) });
        await makeStrike(daysAgo(200));
      }

      await deleteOldChat(prisma, now, 2);

      const left = await reportsAndStrikes();
      expect(Object.values(left.reports)).toEqual([null, null, null, null, null]);
      expect(left.strikes).toEqual([]);
    });
  });

  it('runs from the queue against the current time', async () => {
    const old = await makeRoom({
      createdAt: daysAgo(400),
      closedAt: daysAgo(365),
    });
    const fresh = await makeRoom({ createdAt: new Date(), messages: [new Date()] });

    const jobId = await jobQueue.add('chat-retention', { version: 1 });
    await (await Job.fromId(queue, jobId))?.waitUntilFinished(events, 10_000);

    expect(await roomState(old)).toBeUndefined();
    expect(await roomState(fresh)).toMatchObject({ closedAt: null });
    expect((await snapshot()).messages).toEqual([`${fresh} message 0`]);
  });

  it('ends Voice in each room it closes as idle: drops the seats and publishes voice-left, then room-closed', async () => {
    const idle = await makeRoom({ createdAt: daysAgo(400) });
    const active = await makeRoom({ createdAt: new Date(), messages: [new Date()] });
    const [idleRoom, activeRoom] = await Promise.all(
      [idle, active].map((code) => prisma.room.findUniqueOrThrow({ where: { code } })),
    );
    const [owner, friend] = userIds as [string, string];
    const redisClient = new Redis(redis.getConnectionUrl());
    const subscriber = new Redis(redis.getConnectionUrl());
    const published: unknown[] = [];
    try {
      const seatExpiry = Date.now() + 45_000;
      await redisClient.zadd(`room:${idleRoom.id}:voice`, seatExpiry, owner, seatExpiry, friend);
      await redisClient.zadd(`room:${activeRoom.id}:voice`, seatExpiry, owner);
      subscriber.on('message', (_channel: string, raw: string) => published.push(JSON.parse(raw)));
      await subscriber.subscribe('rooms:v1');

      const jobId = await jobQueue.add('chat-retention', { version: 1 });
      await (await Job.fromId(queue, jobId))?.waitUntilFinished(events, 10_000);
      await vi.waitFor(() => expect(published).toHaveLength(3), { timeout: 2_000 });

      expect(published.slice(0, 2)).toEqual(
        expect.arrayContaining([
          { v: 1, type: 'voice-left', roomId: idleRoom.id, memberId: owner },
          { v: 1, type: 'voice-left', roomId: idleRoom.id, memberId: friend },
        ]),
      );
      expect(published[2]).toEqual({ v: 1, type: 'room-closed', roomId: idleRoom.id });
      expect(await redisClient.exists(`room:${idleRoom.id}:voice`)).toBe(0);
      expect(await redisClient.zrange(`room:${activeRoom.id}:voice`, 0, -1)).toEqual([owner]);
    } finally {
      subscriber.disconnect();
      redisClient.disconnect();
    }
  });

  it('is scheduled nightly at 04:00 UTC and queued by hand with pnpm chat-retention', async () => {
    const schedulers = await queue.getJobSchedulers();
    expect(schedulers).toEqual([
      expect.objectContaining({ key: 'chat-retention', pattern: '0 4 * * *' }),
    ]);

    const messages: string[] = [];
    await queueJob(
      'chat-retention',
      loadEnv({ DATABASE_URL: postgres.getConnectionUri(), REDIS_URL: redis.getConnectionUrl() }),
      jobQueue,
      { log: (message) => messages.push(message) },
    );

    expect(messages).toEqual([expect.stringMatching(/^Queued chat-retention job \S+$/)]);
    const queuedId = messages[0]?.split(' ').at(-1) ?? '';
    await (await Job.fromId(queue, queuedId))?.waitUntilFinished(events, 10_000);
  });

  it('lands in the dead-letter queue after its retries and shows in wgp_queue_dead_letter_jobs', async () => {
    const deadLetters = new Queue('chat-retention-dlq', {
      connection: { url: redis.getConnectionUrl() },
    });
    await prisma.$executeRawUnsafe(
      `CREATE FUNCTION refuse_delete() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'deletes refused'; END $$`,
    );
    await prisma.$executeRawUnsafe(
      `CREATE TRIGGER refuse_delete BEFORE DELETE ON chat_messages FOR EACH STATEMENT EXECUTE FUNCTION refuse_delete()`,
    );
    try {
      await jobQueue.add('chat-retention', { version: 1 });
      await vi.waitFor(async () => expect(await deadLetters.getWaitingCount()).toBe(1), {
        timeout: 15_000,
        interval: 250,
      });
      const [deadLetter] = (await deadLetters.getWaiting()).map((job): unknown => job.data);
      expect(deadLetter).toMatchObject({ payload: { version: 1 }, attempts: 3 });
      const body = await (await fetch(metricsUrl)).text();
      expect(body).toContain('wgp_queue_dead_letter_jobs{queue="chat-retention"} 1');
    } finally {
      await prisma.$executeRawUnsafe('DROP TRIGGER refuse_delete ON chat_messages');
      await prisma.$executeRawUnsafe('DROP FUNCTION refuse_delete');
      await deadLetters.drain();
      await deadLetters.close();
    }
  });
});
