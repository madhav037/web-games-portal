import { applyMigrations, createPrismaClient, type PrismaClient } from '@wgp/db';
import { captureLogs } from '@wgp/observability/testing';
import { syncFeed } from '@wgp/worker/feed-sync';
import { PLAYGAMA, playgamaAdapter } from '@wgp/worker/playgama-source';
import playgamaSample from '@wgp/worker/playgama-sample' with { type: 'json' };
import { Redis } from 'ioredis';
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { type FakeResend, startFakeResend } from '../../../infra/ci/fake-resend.mjs';
import { signInByEmail } from './sign-in.js';
import { type StartedApi, startApi, webOrigin } from './start-api.js';
import { TestClock } from './test-clock.js';

interface Account {
  cookie: string;
  id: string;
}

type UserEvent = Record<string, unknown> & { type: string; to: string[] };

const day = 24 * 60 * 60 * 1000;

describe('Friends safety over HTTP', () => {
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

  async function signInNamed(chatName: string): Promise<Account> {
    const cookie = await signInByEmail(call, resend, `safe${nextEmail++}@example.com`);
    expect((await call('PUT', '/v1/me/chat-name', cookie, { chatName })).status).toBe(204);
    const { id } = await prisma.user.findFirstOrThrow({
      where: { chatName },
      orderBy: { createdAt: 'desc' },
      select: { id: true },
    });
    return { cookie, id };
  }

  async function makeLink(account: Account): Promise<string> {
    const response = await call('POST', '/v1/friend-links', account.cookie);
    expect(response.status).toBe(201);
    return ((await response.json()) as { data: { code: string } }).data.code;
  }

  const readLink = (account: Account, code: string) =>
    call('GET', `/v1/friend-links/${code}`, account.cookie);

  const accept = (account: Account, code: string) =>
    call('POST', `/v1/friend-links/${code}/accept`, account.cookie);

  const decline = (account: Account, code: string, body?: unknown) =>
    call('POST', `/v1/friend-links/${code}/decline`, account.cookie, body);

  const block = (account: Account, memberId: string) =>
    call('PUT', `/v1/me/blocks/${memberId}`, account.cookie);

  async function befriend(sender: Account, receiver: Account) {
    expect((await accept(receiver, await makeLink(sender))).status).toBe(200);
  }

  async function friendIds(account: Account): Promise<string[]> {
    const response = await call('GET', '/v1/me/friends', account.cookie);
    expect(response.status).toBe(200);
    const { data } = (await response.json()) as { data: { friends: { friendId: string }[] } };
    return data.friends.map((one) => one.friendId);
  }

  async function blockedIds(account: Account): Promise<string[]> {
    const response = await call('GET', '/v1/me/blocks', account.cookie);
    expect(response.status).toBe(200);
    return ((await response.json()) as { data: { memberId: string }[] }).data.map(
      (one) => one.memberId,
    );
  }

  async function makeRoom(account: Account): Promise<string> {
    const response = await call('POST', '/v1/rooms', account.cookie, { gameSlug: 'golf-orbit' });
    expect(response.status).toBe(201);
    return ((await response.json()) as { data: { code: string } }).data.code;
  }

  const invite = (account: Account, code: string, friendId: string) =>
    call('POST', `/v1/rooms/${code}/invites`, account.cookie, { friendId });

  async function invites(account: Account): Promise<{ roomCode: string }[]> {
    const response = await call('GET', '/v1/me/room-invites', account.cookie);
    expect(response.status).toBe(200);
    return ((await response.json()) as { data: { roomCode: string }[] }).data;
  }

  const stored = (account: Account) => redis.zcard(`room-invites:${account.id}`);

  async function published(
    during: () => Promise<void>,
    count: number,
    channel = 'users:v1',
  ): Promise<UserEvent[]> {
    const subscriber = new Redis(api.redis.getConnectionUrl());
    const events: UserEvent[] = [];
    try {
      subscriber.on('message', (_channel: string, raw: string) => {
        events.push(JSON.parse(raw) as UserEvent);
      });
      await subscriber.subscribe(channel);
      await during();
      await expect.poll(() => events.length).toBeGreaterThanOrEqual(count);
      await new Promise((resolve) => setTimeout(resolve, 100));
      return events;
    } finally {
      subscriber.disconnect();
    }
  }

  async function errorOf(response: Response, status: number) {
    expect(response.status).toBe(status);
    const { error } = (await response.json()) as { error: { code: string; message: string } };
    return { code: error.code, message: error.message };
  }

  async function expectError(response: Response, status: number, code: string) {
    expect((await errorOf(response, status)).code).toBe(code);
  }

  async function expectSuspended(response: Response, until: Date | null) {
    expect(response.status).toBe(403);
    const { error } = (await response.json()) as {
      error: { code: string; details?: { field: string; message: string }[] };
    };
    expect(error.code).toBe('CHAT_SUSPENDED');
    expect(error.details).toEqual(
      until ? [{ field: 'until', message: until.toISOString() }] : undefined,
    );
  }

  const pause = async (account: Account) => {
    const until = new Date(clock.now().getTime() + day);
    await prisma.user.update({ where: { id: account.id }, data: { chatPausedUntil: until } });
    return until;
  };

  const removeChat = (account: Account) =>
    prisma.user.update({ where: { id: account.id }, data: { chatRemovedAt: clock.now() } });

  beforeAll(async () => {
    resend = await startFakeResend();
    api = await startApi([], {
      clock,
      env: {
        FRIEND_ROOMS: 'on',
        ROOM_VOICE: 'on',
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

  describe('blocks', () => {
    it('blocks a Friend never met in a room, ends the friendship both ways and publishes friend-removed to both', async () => {
      const mia = await signInNamed('Mia');
      const leo = await signInNamed('Leo');
      await befriend(mia, leo);

      const events = await published(async () => {
        expect((await block(mia, leo.id)).status).toBe(204);
        expect((await block(mia, leo.id)).status).toBe(204);
      }, 2);

      expect(events).toEqual(
        expect.arrayContaining([
          { v: 1, type: 'friend-removed', to: [mia.id], friendId: leo.id },
          { v: 1, type: 'friend-removed', to: [leo.id], friendId: mia.id },
        ]),
      );
      expect(events).toHaveLength(2);
      expect(await friendIds(mia)).toEqual([]);
      expect(await friendIds(leo)).toEqual([]);
      expect(await blockedIds(mia)).toEqual([leo.id]);
    });

    it('still refuses blocking an Account that is neither a Friend nor met in a room', async () => {
      const mia = await signInNamed('Mia');
      const ada = await signInNamed('Ada');
      await expectError(await block(mia, ada.id), 404, 'REPORT_TARGET_NOT_FOUND');
    });

    it('answers FRIEND_LINK_NOT_FOUND, like an unknown link, to both Accounts of a blocked pair', async () => {
      const mia = await signInNamed('Mia');
      const leo = await signInNamed('Leo');
      await befriend(mia, leo);
      const miasLink = await makeLink(mia);
      const leosLink = await makeLink(leo);
      expect((await block(leo, mia.id)).status).toBe(204);
      const unknown = await errorOf(await readLink(mia, 'zzzzzzzz'), 404);

      for (const [reader, code] of [
        [leo, miasLink],
        [mia, leosLink],
      ] as const) {
        expect(await errorOf(await readLink(reader, code), 404)).toEqual(unknown);
        expect(await errorOf(await accept(reader, code), 404)).toEqual(unknown);
        expect(await errorOf(await decline(reader, code), 404)).toEqual(unknown);
      }
      expect(await friendIds(mia)).toEqual([]);
    });

    it('lets the link work again for the pair once unblocked', async () => {
      const mia = await signInNamed('Mia');
      const leo = await signInNamed('Leo');
      await befriend(mia, leo);
      const code = await makeLink(mia);
      expect((await block(leo, mia.id)).status).toBe(204);
      expect((await call('DELETE', `/v1/me/blocks/${mia.id}`, leo.cookie)).status).toBe(204);

      expect((await accept(leo, code)).status).toBe(200);
      expect(await friendIds(leo)).toEqual([mia.id]);
    });

    it('declines and blocks the sender with block: true, and only declines without it', async () => {
      const mia = await signInNamed('Mia');
      const leo = await signInNamed('Leo');
      const ada = await signInNamed('Ada');
      const miasLink = await makeLink(mia);
      const adasLink = await makeLink(ada);

      expect((await decline(leo, miasLink, { block: true })).status).toBe(204);
      expect((await decline(leo, adasLink, { block: false })).status).toBe(204);

      expect(await blockedIds(leo)).toEqual([mia.id]);
      await expectError(await readLink(leo, miasLink), 404, 'FRIEND_LINK_NOT_FOUND');
      await expectError(await readLink(leo, await makeLink(mia)), 404, 'FRIEND_LINK_NOT_FOUND');
      expect((await readLink(leo, await makeLink(ada))).status).toBe(200);
      await expectError(
        await decline(leo, await makeLink(ada), { block: 'yes' }),
        400,
        'VALIDATION_FAILED',
      );
    });

    it('publishes voice-peers-changed for both when Decline and block lands while the pair sit in Voice together', async () => {
      const mia = await signInNamed('Mia');
      const leo = await signInNamed('Leo');
      const ada = await signInNamed('Ada');
      const code = await makeRoom(mia);
      for (const account of [leo, ada]) {
        expect((await call('POST', `/v1/rooms/${code}/members`, account.cookie)).status).toBe(200);
      }
      for (const account of [mia, leo, ada]) {
        const seat = `/v1/rooms/${code}/voice?callId=${randomUUID()}`;
        expect((await call('POST', seat, account.cookie)).status).toBe(200);
      }
      const miasLink = await makeLink(mia);

      const events = await published(
        async () => {
          expect((await decline(leo, miasLink, { block: true })).status).toBe(204);
        },
        2,
        'rooms:v1',
      );

      const changes = events
        .filter((event) => event.type === 'voice-peers-changed')
        .map((event) => ({ memberId: event.memberId, peers: event.peers }))
        .sort((one, other) => String(one.memberId).localeCompare(String(other.memberId)));
      expect(changes).toEqual(
        [
          { memberId: mia.id, peers: [ada.id] },
          { memberId: leo.id, peers: [ada.id] },
        ].sort((one, other) => one.memberId.localeCompare(other.memberId)),
      );
    });

    it('drops Room invites between the pair on block and never delivers one after', async () => {
      const mia = await signInNamed('Mia');
      const leo = await signInNamed('Leo');
      await befriend(mia, leo);
      const miasRoom = await makeRoom(mia);
      const leosRoom = await makeRoom(leo);
      expect((await invite(mia, miasRoom, leo.id)).status).toBe(204);
      expect((await invite(leo, leosRoom, mia.id)).status).toBe(204);
      expect(await stored(leo)).toBe(1);
      expect((await call('PUT', '/v1/me/show-presence', mia.cookie, { show: true })).status).toBe(
        204,
      );

      expect((await block(leo, mia.id)).status).toBe(204);
      expect(await stored(leo)).toBe(0);
      expect(await stored(mia)).toBe(0);

      const events = await published(async () => {
        expect((await invite(mia, miasRoom, leo.id)).status).toBe(204);
        expect((await invite(leo, leosRoom, mia.id)).status).toBe(204);
        expect((await call('PUT', '/v1/me/presence', mia.cookie, {})).status).toBe(204);
      }, 0);
      expect(events.filter((event) => event.type === 'room-invite')).toEqual([]);
      expect(await invites(leo)).toEqual([]);
      expect(await invites(mia)).toEqual([]);
    });

    it('logs no line that carries the blocked Account', async () => {
      const mia = await signInNamed('Mia');
      const leo = await signInNamed('Leo');
      const ada = await signInNamed('Ada');
      await befriend(mia, leo);
      const adasLink = await makeLink(ada);

      const lines = await captureLogs(async () => {
        expect((await block(mia, leo.id)).status).toBe(204);
        expect((await decline(mia, adasLink, { block: true })).status).toBe(204);
      });

      expect(lines.some((line) => line.action === 'block')).toBe(true);
      expect(JSON.stringify(lines)).not.toContain(leo.id);
      expect(JSON.stringify(lines)).not.toContain(ada.id);
      expect(JSON.stringify(lines)).not.toContain(adasLink);
    });
  });

  describe('Chat access', () => {
    it('answers CHAT_SUSPENDED with until to making a link, accepting and inviting while paused', async () => {
      const mia = await signInNamed('Mia');
      const leo = await signInNamed('Leo');
      await befriend(mia, leo);
      const room = await makeRoom(mia);
      const leosLink = await makeLink(leo);
      const until = await pause(mia);

      await expectSuspended(await call('POST', '/v1/friend-links', mia.cookie), until);
      await expectSuspended(await accept(mia, leosLink), until);
      await expectSuspended(await invite(mia, room, leo.id), until);
      expect(await stored(leo)).toBe(0);
      expect((await readLink(leo, leosLink)).status).toBe(200);
    });

    it('answers CHAT_SUSPENDED without until while chat is removed', async () => {
      const mia = await signInNamed('Mia');
      const leo = await signInNamed('Leo');
      const leosLink = await makeLink(leo);
      await removeChat(mia);

      await expectSuspended(await call('POST', '/v1/friend-links', mia.cookie), null);
      await expectSuspended(await accept(mia, leosLink), null);
    });

    it('silently drops Room invites to a paused Account, also ones sent before the pause', async () => {
      const mia = await signInNamed('Mia');
      const leo = await signInNamed('Leo');
      const ada = await signInNamed('Ada');
      await befriend(mia, leo);
      await befriend(ada, leo);
      const adasRoom = await makeRoom(ada);
      expect((await invite(ada, adasRoom, leo.id)).status).toBe(204);
      await pause(leo);
      const room = await makeRoom(mia);
      expect((await call('PUT', '/v1/me/show-presence', mia.cookie, { show: true })).status).toBe(
        204,
      );

      const events = await published(async () => {
        expect((await invite(mia, room, leo.id)).status).toBe(204);
        expect((await call('PUT', '/v1/me/presence', mia.cookie, {})).status).toBe(204);
      }, 1);

      expect(events.filter((event) => event.type === 'room-invite')).toEqual([]);
      expect(await invites(leo)).toEqual([]);
    });

    it('keeps Friends, Presence, Remove and Block working while paused', async () => {
      const mia = await signInNamed('Mia');
      const leo = await signInNamed('Leo');
      const ada = await signInNamed('Ada');
      await befriend(leo, mia);
      await befriend(ada, mia);
      expect((await call('PUT', '/v1/me/show-presence', mia.cookie, { show: true })).status).toBe(
        204,
      );
      await pause(mia);

      expect((await call('PUT', '/v1/me/presence', mia.cookie, {})).status).toBe(204);
      const response = await call('GET', '/v1/me/friends', leo.cookie);
      const { data } = (await response.json()) as {
        data: { friends: { friendId: string; presence: { state: string } }[] };
      };
      expect(data.friends).toEqual([
        expect.objectContaining({
          friendId: mia.id,
          presence: expect.objectContaining({ state: 'online' }),
        }),
      ]);
      expect((await friendIds(mia)).sort()).toEqual([leo.id, ada.id].sort());
      expect((await call('DELETE', `/v1/me/friends/${leo.id}`, mia.cookie)).status).toBe(204);
      expect((await block(mia, ada.id)).status).toBe(204);
      expect(await friendIds(mia)).toEqual([]);
    });
  });
});
