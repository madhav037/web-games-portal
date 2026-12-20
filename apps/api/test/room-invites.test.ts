import { applyMigrations, createPrismaClient, type PrismaClient } from '@wgp/db';
import { captureLogs } from '@wgp/observability/testing';
import { syncFeed } from '@wgp/worker/feed-sync';
import { PLAYGAMA, playgamaAdapter } from '@wgp/worker/playgama-source';
import playgamaSample from '@wgp/worker/playgama-sample' with { type: 'json' };
import { Redis } from 'ioredis';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { type FakeResend, startFakeResend } from '../../../infra/ci/fake-resend.mjs';
import { signInByEmail } from './sign-in.js';
import { type StartedApi, startApi, webOrigin } from './start-api.js';
import { TestClock } from './test-clock.js';

interface RoomInvite {
  roomCode: string;
  gameSlug: string;
  gameTitle: string;
  fromChatName: string;
  expiresAt: string;
}

type UserEvent = Record<string, unknown> & { type: string; to: string[] };

const tenMinutes = 10 * 60 * 1000;

describe('Room invites over HTTP', () => {
  const clock = new TestClock();
  let api: StartedApi;
  let prisma: PrismaClient;
  let redis: Redis;
  let resend: FakeResend;
  let nextIp = 1;
  let nextEmail = 1;

  function call(method: string, path: string, cookie?: string, body?: unknown) {
    return fetch(`${api.baseUrl}${path}`, {
      method,
      headers: {
        'x-forwarded-for': `198.51.100.${nextIp++ % 250}`,
        origin: webOrigin,
        ...(body === undefined ? {} : { 'content-type': 'application/json' }),
        ...(cookie ? { cookie } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  }

  async function signInNamed(chatName: string): Promise<{ cookie: string; id: string }> {
    const cookie = await signInByEmail(call, resend, `invite${nextEmail++}@example.com`);
    expect((await call('PUT', '/v1/me/chat-name', cookie, { chatName })).status).toBe(204);
    const { id } = await prisma.user.findFirstOrThrow({
      where: { chatName },
      orderBy: { createdAt: 'desc' },
      select: { id: true },
    });
    return { cookie, id };
  }

  async function befriend(sender: string, receiver: string) {
    const made = await call('POST', '/v1/friend-links', sender);
    const { code } = ((await made.json()) as { data: { code: string } }).data;
    expect((await call('POST', `/v1/friend-links/${code}/accept`, receiver)).status).toBe(200);
  }

  async function makeRoom(cookie: string, gameSlug = 'golf-orbit'): Promise<string> {
    const response = await call('POST', '/v1/rooms', cookie, { gameSlug });
    expect(response.status).toBe(201);
    return ((await response.json()) as { data: { code: string } }).data.code;
  }

  const join = (cookie: string, code: string) => call('POST', `/v1/rooms/${code}/members`, cookie);

  const invite = (cookie: string | undefined, code: string, friendId: string) =>
    call('POST', `/v1/rooms/${code}/invites`, cookie, { friendId });

  const dismiss = (cookie: string | undefined, code: string) =>
    call('DELETE', `/v1/me/room-invites/${code}`, cookie);

  async function invites(cookie: string): Promise<RoomInvite[]> {
    const response = await call('GET', '/v1/me/room-invites', cookie);
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('private, no-store');
    return ((await response.json()) as { data: RoomInvite[] }).data;
  }

  async function friendsInRoom() {
    const mia = await signInNamed('Mia');
    const leo = await signInNamed('Leo');
    await befriend(mia.cookie, leo.cookie);
    const code = await makeRoom(mia.cookie);
    return { mia, leo, code };
  }

  async function published(during: () => Promise<void>, count: number): Promise<UserEvent[]> {
    const subscriber = new Redis(api.redis.getConnectionUrl());
    const events: UserEvent[] = [];
    try {
      subscriber.on('message', (_channel: string, raw: string) => {
        events.push(JSON.parse(raw) as UserEvent);
      });
      await subscriber.subscribe('users:v1');
      await during();
      await expect.poll(() => events.length).toBeGreaterThanOrEqual(count);
      await new Promise((resolve) => setTimeout(resolve, 100));
      return events;
    } finally {
      subscriber.disconnect();
    }
  }

  async function expectError(response: Response, status: number, code: string) {
    expect(response.status).toBe(status);
    expect(await response.json()).toMatchObject({ error: { code } });
  }

  const stored = (friendId: string) => redis.zcard(`room-invites:${friendId}`);

  beforeAll(async () => {
    resend = await startFakeResend();
    api = await startApi([], {
      clock,
      env: {
        FRIEND_ROOMS: 'on',
        RESEND_BASE_URL: resend.url,
        RESEND_API_KEY: 're_test_fake',
        RESEND_FROM: 'playnest <sign-in@example.com>',
      },
    });
    const databaseUrl = api.postgres.getConnectionUri();
    applyMigrations(databaseUrl);
    prisma = createPrismaClient(databaseUrl);
    redis = new Redis(api.redis.getConnectionUrl());
    await syncFeed(
      prisma,
      PLAYGAMA,
      playgamaAdapter(async () => playgamaSample),
    );
  });

  afterAll(async () => {
    redis?.disconnect();
    await prisma?.$disconnect();
    await api?.stop();
    await resend?.stop();
  });

  it('delivers an invite to a Friend on users:v1 and lists it to them for 10 minutes', async () => {
    const { mia, leo, code } = await friendsInRoom();
    const { title } = await prisma.game.findUniqueOrThrow({ where: { slug: 'golf-orbit' } });
    const expected = {
      roomCode: code,
      gameSlug: 'golf-orbit',
      gameTitle: title,
      fromChatName: 'Mia',
      expiresAt: new Date(clock.now().getTime() + tenMinutes).toISOString(),
    };

    const events = await published(async () => {
      expect((await invite(mia.cookie, code.toUpperCase(), leo.id)).status).toBe(204);
    }, 1);

    expect(events).toEqual([{ v: 1, type: 'room-invite', to: [leo.id], invite: expected }]);
    expect(await invites(leo.cookie)).toEqual([expected]);
    expect(await invites(mia.cookie)).toEqual([]);
  });

  it('answers 204 and stores nothing for a non-Friend, a removed Member, a current Member or yourself', async () => {
    const { mia, leo, code } = await friendsInRoom();
    const ada = await signInNamed('Ada');
    const sam = await signInNamed('Sam');
    await befriend(mia.cookie, sam.cookie);
    expect((await join(sam.cookie, code)).status).toBe(200);
    expect((await join(leo.cookie, code)).status).toBe(200);
    expect((await call('DELETE', `/v1/rooms/${code}/members/${leo.id}`, mia.cookie)).status).toBe(
      204,
    );

    const events = await published(async () => {
      for (const target of [ada.id, leo.id, sam.id, mia.id]) {
        expect((await invite(mia.cookie, code, target)).status).toBe(204);
      }
      await befriend(mia.cookie, ada.cookie);
    }, 2);

    expect(events.map((event) => event.type)).toEqual(['friend-added', 'friend-added']);
    for (const target of [ada, leo, sam, mia]) {
      expect(await stored(target.id)).toBe(0);
      expect(await invites(target.cookie)).toEqual([]);
    }
  });

  it('treats the same room and Friend again within 10 minutes as a no-op, and invites again after', async () => {
    const { mia, leo, code } = await friendsInRoom();
    const sam = await signInNamed('Sam');
    await befriend(sam.cookie, leo.cookie);
    expect((await join(sam.cookie, code)).status).toBe(200);

    const events = await published(async () => {
      expect((await invite(mia.cookie, code, leo.id)).status).toBe(204);
      clock.advance(tenMinutes - 1000);
      expect((await invite(mia.cookie, code, leo.id)).status).toBe(204);
      expect((await invite(sam.cookie, code, leo.id)).status).toBe(204);
    }, 1);

    expect(events.map((event) => event.type)).toEqual(['room-invite']);
    expect(await stored(leo.id)).toBe(1);

    clock.advance(2000);
    expect(await invites(leo.cookie)).toEqual([]);
    expect((await invite(sam.cookie, code, leo.id)).status).toBe(204);
    expect(await invites(leo.cookie)).toMatchObject([{ roomCode: code, fromChatName: 'Sam' }]);
  });

  it('drops an invite once it expires, its room closes or its inviter is no longer a Friend', async () => {
    const leo = await signInNamed('Leo');
    const [mia, ada, sam] = await Promise.all(['Mia', 'Ada', 'Sam'].map(signInNamed));
    const codes: string[] = [];
    for (const inviter of [mia, ada, sam]) {
      await befriend(inviter.cookie, leo.cookie);
      const code = await makeRoom(inviter.cookie);
      codes.push(code);
      expect((await invite(inviter.cookie, code, leo.id)).status).toBe(204);
    }
    expect((await invites(leo.cookie)).map((one) => one.roomCode).sort()).toEqual(
      [...codes].sort(),
    );

    expect((await call('DELETE', `/v1/rooms/${codes[0]}/members/me`, mia.cookie)).status).toBe(204);
    expect((await call('DELETE', `/v1/me/friends/${ada.id}`, leo.cookie)).status).toBe(204);
    expect((await invites(leo.cookie)).map((one) => one.roomCode)).toEqual([codes[2]]);

    clock.advance(tenMinutes);
    expect(await invites(leo.cookie)).toEqual([]);
  });

  it('keeps at most 20 invites, newest first', async () => {
    const leo = await signInNamed('Leo');
    const inviters = await Promise.all(['Mia', 'Ada', 'Sam'].map(signInNamed));
    for (const inviter of inviters) await befriend(inviter.cookie, leo.cookie);
    const codes: string[] = [];
    for (let index = 0; index < 21; index++) {
      const inviter = inviters[index % inviters.length]?.cookie ?? '';
      const code = await makeRoom(inviter);
      codes.push(code);
      expect((await invite(inviter, code, leo.id)).status).toBe(204);
      clock.advance(1000);
    }

    expect(await stored(leo.id)).toBe(20);
    expect((await invites(leo.cookie)).map((one) => one.roomCode)).toEqual(
      codes.slice(1).reverse(),
    );
  });

  it('dismisses an invite in any letter case, idempotently, and tells my other tabs', async () => {
    const { mia, leo, code } = await friendsInRoom();
    expect((await invite(mia.cookie, code, leo.id)).status).toBe(204);

    const events = await published(async () => {
      expect((await dismiss(leo.cookie, code.toUpperCase())).status).toBe(204);
      expect((await dismiss(leo.cookie, code)).status).toBe(204);
      expect((await dismiss(leo.cookie, 'nope')).status).toBe(204);
    }, 1);

    expect(events).toEqual([{ v: 1, type: 'room-invite-gone', to: [leo.id], roomCode: code }]);
    expect(await invites(leo.cookie)).toEqual([]);
    expect(await stored(leo.id)).toBe(0);
  });

  it('removes the invite when the Friend joins the room and tells them', async () => {
    const { mia, leo, code } = await friendsInRoom();
    const other = await makeRoom(mia.cookie, 'master-chess');
    expect((await invite(mia.cookie, code, leo.id)).status).toBe(204);
    expect((await invite(mia.cookie, other, leo.id)).status).toBe(204);

    const events = await published(async () => {
      expect((await join(leo.cookie, code)).status).toBe(200);
    }, 1);

    expect(events).toEqual([{ v: 1, type: 'room-invite-gone', to: [leo.id], roomCode: code }]);
    expect((await invites(leo.cookie)).map((one) => one.roomCode)).toEqual([other]);
  });

  it('invites and joins between new Friends who both have activity off', async () => {
    const { mia, leo, code } = await friendsInRoom();
    for (const { cookie } of [mia, leo]) {
      const response = await call('GET', '/v1/me/friends', cookie);
      expect(((await response.json()) as { data: { showPresence: boolean } }).data).toMatchObject({
        showPresence: false,
      });
    }

    const events = await published(async () => {
      expect((await invite(mia.cookie, code, leo.id)).status).toBe(204);
    }, 1);

    expect(events.map(({ type, to }) => ({ type, to }))).toEqual([
      { type: 'room-invite', to: [leo.id] },
    ]);
    expect((await invites(leo.cookie)).map((one) => one.roomCode)).toEqual([code]);
    expect((await join(leo.cookie, code)).status).toBe(200);
    expect(await invites(leo.cookie)).toEqual([]);
  });

  it('answers NOT_ROOM_MEMBER, REMOVED_FROM_ROOM, ROOM_CLOSED and ROOM_NOT_FOUND to an inviter outside an open room', async () => {
    const { mia, leo, code } = await friendsInRoom();
    const sam = await signInNamed('Sam');
    await befriend(sam.cookie, leo.cookie);

    await expectError(await invite(sam.cookie, code, leo.id), 403, 'NOT_ROOM_MEMBER');
    expect((await join(sam.cookie, code)).status).toBe(200);
    expect((await call('DELETE', `/v1/rooms/${code}/members/${sam.id}`, mia.cookie)).status).toBe(
      204,
    );
    await expectError(await invite(sam.cookie, code, leo.id), 403, 'REMOVED_FROM_ROOM');
    await prisma.room.update({ where: { code }, data: { closedAt: clock.now() } });
    await expectError(await invite(mia.cookie, code, leo.id), 410, 'ROOM_CLOSED');
    await expectError(await invite(mia.cookie, 'zzzzzzzz', leo.id), 404, 'ROOM_NOT_FOUND');
    await expectError(await invite(mia.cookie, code, 'not-a-uuid'), 400, 'VALIDATION_FAILED');
    expect(await stored(leo.id)).toBe(0);
  });

  it('answers NOT_SIGNED_IN to a Guest on every invite route', async () => {
    const { leo, code } = await friendsInRoom();
    await expectError(await invite(undefined, code, leo.id), 401, 'NOT_SIGNED_IN');
    await expectError(await call('GET', '/v1/me/room-invites'), 401, 'NOT_SIGNED_IN');
    await expectError(await dismiss(undefined, code), 401, 'NOT_SIGNED_IN');
  });

  it('answers RATE_LIMITED to the 31st invite from one Account in an hour', async () => {
    const { mia, leo, code } = await friendsInRoom();
    for (let index = 0; index < 30; index++) {
      expect((await invite(mia.cookie, code, leo.id)).status).toBe(204);
    }
    await expectError(await invite(mia.cookie, code, leo.id), 429, 'RATE_LIMITED');
  });

  it('logs the invite with the inviter and room ID only, never the Friend or a room code', async () => {
    const { mia, leo, code } = await friendsInRoom();
    const lines = await captureLogs(async () => {
      expect((await invite(mia.cookie, code, leo.id)).status).toBe(204);
      expect(await invites(leo.cookie)).toHaveLength(1);
      expect((await dismiss(leo.cookie, code)).status).toBe(204);
    });

    const actions = lines.filter((line) => line.event === 'room-action');
    expect(actions.map(({ userId, action }) => ({ userId, action }))).toEqual([
      { userId: mia.id, action: 'invite' },
    ]);
    expect(Object.keys(actions[0] ?? {})).not.toContain('friendId');
    expect(JSON.stringify(lines.filter((line) => line.userId !== leo.id))).not.toContain(leo.id);
    expect(JSON.stringify(lines)).not.toContain(code);
  });
});
