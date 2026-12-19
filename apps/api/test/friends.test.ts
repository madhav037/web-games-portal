import type { INestApplication } from '@nestjs/common';
import { applyMigrations, createPrismaClient, type PrismaClient } from '@wgp/db';
import { captureLogs, freePort } from '@wgp/observability/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { type FakeResend, startFakeResend } from '../../../infra/ci/fake-resend.mjs';
import { createApp } from '../src/app.js';
import { signInByEmail } from './sign-in.js';
import { type StartedApi, startApi, testEnv, webOrigin } from './start-api.js';

interface FriendLink {
  code: string;
  url: string;
  expiresAt: string;
}

interface FriendLinkView {
  fromChatName: string;
  own: boolean;
  alreadyFriends: boolean;
  expiresAt: string;
}

interface Friend {
  friendId: string;
  chatName: string;
  presence: { state: string };
}

const codePattern = /^[a-hjkmnp-z2-9]{8}$/;
const weekMs = 7 * 24 * 60 * 60 * 1000;
const resendEnv = {
  RESEND_API_KEY: 're_test_fake',
  RESEND_FROM: 'playnest <sign-in@example.com>',
};

describe('Friends over HTTP', () => {
  let api: StartedApi;
  let prisma: PrismaClient;
  let resend: FakeResend;
  let metricsUrl: string;
  let nextIp = 1;
  let nextEmail = 1;

  function call(method: string, path: string, cookie?: string, body?: unknown, baseUrl?: string) {
    return fetch(`${baseUrl ?? api.baseUrl}${path}`, {
      method,
      headers: {
        'x-forwarded-for': `198.51.100.${nextIp++}`,
        origin: webOrigin,
        ...(body === undefined ? {} : { 'content-type': 'application/json' }),
        ...(cookie ? { cookie } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  }

  const signIn = () => signInByEmail(call, resend, `pal${nextEmail++}@example.com`);

  async function signInNamed(chatName: string): Promise<string> {
    const cookie = await signIn();
    expect((await call('PUT', '/v1/me/chat-name', cookie, { chatName })).status).toBe(204);
    return cookie;
  }

  async function makeLink(cookie: string): Promise<FriendLink> {
    const response = await call('POST', '/v1/friend-links', cookie);
    expect(response.status).toBe(201);
    return ((await response.json()) as { data: FriendLink }).data;
  }

  const readLink = (cookie: string | undefined, code: string) =>
    call('GET', `/v1/friend-links/${code}`, cookie);

  const accept = (cookie: string | undefined, code: string) =>
    call('POST', `/v1/friend-links/${code}/accept`, cookie);

  const decline = (cookie: string | undefined, code: string) =>
    call('POST', `/v1/friend-links/${code}/decline`, cookie);

  const cancel = (cookie: string | undefined, code: string) =>
    call('DELETE', `/v1/me/friend-links/${code}`, cookie);

  const removeFriend = (cookie: string | undefined, friendId: string) =>
    call('DELETE', `/v1/me/friends/${friendId}`, cookie);

  async function openLinks(cookie: string): Promise<FriendLink[]> {
    const response = await call('GET', '/v1/me/friend-links', cookie);
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('private, no-store');
    return ((await response.json()) as { data: FriendLink[] }).data;
  }

  async function befriend(sender: string, receiver: string): Promise<Friend> {
    const response = await accept(receiver, (await makeLink(sender)).code);
    expect(response.status).toBe(200);
    return ((await response.json()) as { data: { friend: Friend } }).data.friend;
  }

  const newestIdNamed = async (chatName: string) =>
    (await prisma.user.findFirstOrThrow({ where: { chatName }, orderBy: { createdAt: 'desc' } }))
      .id;

  async function giveFriends(userId: string, count: number) {
    const others = await prisma.user.createManyAndReturn({
      data: Array.from({ length: count }, (_, index) => ({
        adultConfirmedAt: new Date(),
        chatName: `Pal ${index}`,
      })),
      select: { id: true },
    });
    await prisma.friendship.createMany({
      data: others.map(({ id }) =>
        id < userId ? { userAId: id, userBId: userId } : { userAId: userId, userBId: id },
      ),
    });
  }

  async function friends(cookie: string) {
    const response = await call('GET', '/v1/me/friends', cookie);
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('private, no-store');
    return ((await response.json()) as { data: { showPresence: boolean; friends: Friend[] } }).data;
  }

  async function expectError(response: Response, status: number, code: string) {
    expect(response.status).toBe(status);
    expect(await response.json()).toMatchObject({ error: { code } });
  }

  beforeAll(async () => {
    resend = await startFakeResend();
    const metricsPort = await freePort();
    metricsUrl = `http://127.0.0.1:${metricsPort}/metrics`;
    api = await startApi([], {
      env: {
        FRIEND_ROOMS: 'on',
        RESEND_BASE_URL: resend.url,
        METRICS_PORT: String(metricsPort),
        ...resendEnv,
      },
    });
    const databaseUrl = api.postgres.getConnectionUri();
    applyMigrations(databaseUrl);
    prisma = createPrismaClient(databaseUrl);
  });

  afterAll(async () => {
    await prisma?.$disconnect();
    await api?.stop();
    await resend?.stop();
  });

  it('makes a 7-day Friend link at /f/<code> for an Account with a chat name', async () => {
    const before = Date.now();

    const response = await call('POST', '/v1/friend-links', await signInNamed('Mia'));

    expect(response.status).toBe(201);
    expect(response.headers.get('cache-control')).toBe('private, no-store');
    const { data } = (await response.json()) as { data: FriendLink };
    expect(data.code).toMatch(codePattern);
    expect(data.url).toBe(`${webOrigin}/f/${data.code}`);
    const expiresIn = new Date(data.expiresAt).getTime() - before;
    expect(expiresIn).toBeGreaterThan(weekMs - 60_000);
    expect(expiresIn).toBeLessThanOrEqual(weekMs + 60_000);
  });

  it('answers CHAT_NAME_REQUIRED to making or accepting a link without a chat name', async () => {
    const nameless = await signIn();
    const { code } = await makeLink(await signInNamed('Mia'));

    await expectError(await call('POST', '/v1/friend-links', nameless), 409, 'CHAT_NAME_REQUIRED');
    await expectError(await accept(nameless, code), 409, 'CHAT_NAME_REQUIRED');
    expect((await readLink(nameless, code)).status).toBe(200);
  });

  it('shows a link to another Account with the sender’s chat name, whatever the case of the code', async () => {
    const mia = await signInNamed('Mia');
    const link = await makeLink(mia);

    const response = await readLink(await signInNamed('Leo'), link.code.toUpperCase());

    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('private, no-store');
    expect(((await response.json()) as { data: FriendLinkView }).data).toEqual({
      fromChatName: 'Mia',
      own: false,
      alreadyFriends: false,
      expiresAt: link.expiresAt,
    });
    expect(
      ((await (await readLink(mia, link.code)).json()) as { data: FriendLinkView }).data,
    ).toMatchObject({ own: true });
  });

  it('makes both Accounts Friends on accept, lists each to the other, and works only once', async () => {
    const mia = await signInNamed('Mia');
    const leo = await signInNamed('Leo');
    const sam = await signInNamed('Sam');
    const { code } = await makeLink(mia);

    const accepted = await accept(leo, code.toUpperCase());

    expect(accepted.status).toBe(200);
    expect(accepted.headers.get('cache-control')).toBe('private, no-store');
    const { friend } = ((await accepted.json()) as { data: { friend: Friend } }).data;
    expect(friend).toEqual({
      friendId: expect.any(String),
      chatName: 'Mia',
      presence: { state: 'none' },
    });
    expect(await friends(leo)).toEqual({ showPresence: true, friends: [friend] });
    expect((await friends(mia)).friends).toEqual([
      { friendId: expect.any(String), chatName: 'Leo', presence: { state: 'none' } },
    ]);
    await expectError(await accept(sam, code), 404, 'FRIEND_LINK_NOT_FOUND');
    await expectError(await readLink(sam, code), 404, 'FRIEND_LINK_NOT_FOUND');
    expect((await friends(sam)).friends).toEqual([]);
  });

  it('answers FRIEND_LINK_NOT_FOUND to an expired, unknown or malformed link', async () => {
    const { code } = await makeLink(await signInNamed('Mia'));
    await prisma.friendLink.update({
      where: { code },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    const leo = await signInNamed('Leo');

    for (const typed of [code, 'abcdefgh', 'nope']) {
      await expectError(await readLink(leo, typed), 404, 'FRIEND_LINK_NOT_FOUND');
      await expectError(await accept(leo, typed), 404, 'FRIEND_LINK_NOT_FOUND');
    }
    expect((await friends(leo)).friends).toEqual([]);
  });

  it('refuses accepting your own link with VALIDATION_FAILED and keeps it', async () => {
    const mia = await signInNamed('Mia');
    const { code } = await makeLink(mia);

    await expectError(await accept(mia, code), 400, 'VALIDATION_FAILED');

    expect((await readLink(await signInNamed('Leo'), code)).status).toBe(200);
    expect((await friends(mia)).friends).toEqual([]);
  });

  it('answers already-Friends with the friend and keeps the link for someone else', async () => {
    const mia = await signInNamed('Mia');
    const leo = await signInNamed('Leo');
    expect((await accept(leo, (await makeLink(mia)).code)).status).toBe(200);
    const second = await makeLink(mia);

    const view = (await (await readLink(leo, second.code)).json()) as { data: FriendLinkView };
    const again = await accept(leo, second.code);

    expect(view.data.alreadyFriends).toBe(true);
    expect(again.status).toBe(200);
    expect(((await again.json()) as { data: { friend: Friend } }).data.friend.chatName).toBe('Mia');
    expect((await friends(leo)).friends).toHaveLength(1);
    expect((await accept(await signInNamed('Sam'), second.code)).status).toBe(200);
    expect((await friends(mia)).friends.map((friend) => friend.chatName)).toEqual(['Leo', 'Sam']);
  });

  it('lists Friends sorted by chat name, whatever the case', async () => {
    const mia = await signInNamed('Mia');
    for (const name of ['zoe', 'Ada', 'bo']) {
      expect((await accept(await signInNamed(name), (await makeLink(mia)).code)).status).toBe(200);
    }

    expect((await friends(mia)).friends.map((friend) => friend.chatName)).toEqual([
      'Ada',
      'bo',
      'zoe',
    ]);
  });

  it('declines a link: it stops working, nobody becomes Friends and the sender just loses it', async () => {
    const mia = await signInNamed('Mia');
    const leo = await signInNamed('Leo');
    const { code } = await makeLink(mia);

    const declined = await decline(leo, code.toUpperCase());

    expect(declined.status).toBe(204);
    expect(declined.headers.get('cache-control')).toBe('private, no-store');
    expect((await friends(leo)).friends).toEqual([]);
    expect((await friends(mia)).friends).toEqual([]);
    expect(await openLinks(mia)).toEqual([]);
    const sam = await signInNamed('Sam');
    await expectError(await readLink(sam, code), 404, 'FRIEND_LINK_NOT_FOUND');
    await expectError(await accept(sam, code), 404, 'FRIEND_LINK_NOT_FOUND');
    await expectError(await decline(leo, code), 404, 'FRIEND_LINK_NOT_FOUND');
  });

  it('refuses declining your own link with VALIDATION_FAILED and keeps it', async () => {
    const mia = await signInNamed('Mia');
    const { code } = await makeLink(mia);

    await expectError(await decline(mia, code), 400, 'VALIDATION_FAILED');

    expect((await openLinks(mia)).map((link) => link.code)).toEqual([code]);
  });

  it('lists my open links newest first, without used, expired or other Accounts’ links', async () => {
    const mia = await signInNamed('Mia');
    const leo = await signInNamed('Leo');
    const used = await makeLink(mia);
    const expired = await makeLink(mia);
    const older = await makeLink(mia);
    const newer = await makeLink(mia);
    await makeLink(leo);
    expect((await accept(leo, used.code)).status).toBe(200);
    await prisma.friendLink.update({
      where: { code: expired.code },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    await prisma.friendLink.update({
      where: { code: older.code },
      data: { createdAt: new Date(Date.now() - 60_000) },
    });

    expect(await openLinks(mia)).toEqual([newer, older]);
  });

  it('cancels my link at once, idempotently, and ignores a cancel of another Account’s link', async () => {
    const mia = await signInNamed('Mia');
    const leo = await signInNamed('Leo');
    const mine = await makeLink(mia);
    const theirs = await makeLink(leo);

    const cancelled = await cancel(mia, mine.code.toUpperCase());

    expect(cancelled.status).toBe(204);
    expect(cancelled.headers.get('cache-control')).toBe('private, no-store');
    await expectError(await readLink(leo, mine.code), 404, 'FRIEND_LINK_NOT_FOUND');
    await expectError(await accept(leo, mine.code), 404, 'FRIEND_LINK_NOT_FOUND');
    expect(await openLinks(mia)).toEqual([]);
    expect((await cancel(mia, mine.code)).status).toBe(204);
    expect((await cancel(mia, 'nope')).status).toBe(204);
    expect((await cancel(mia, theirs.code)).status).toBe(204);
    expect(await openLinks(leo)).toEqual([theirs]);
  });

  it('removes a Friend from both lists, idempotently', async () => {
    const mia = await signInNamed('Mia');
    const leo = await signInNamed('Leo');
    const sam = await signInNamed('Sam');
    const leoAsFriend = await befriend(leo, mia);
    await befriend(sam, mia);

    const removed = await removeFriend(mia, leoAsFriend.friendId);

    expect(removed.status).toBe(204);
    expect(removed.headers.get('cache-control')).toBe('private, no-store');
    expect((await friends(mia)).friends.map((friend) => friend.chatName)).toEqual(['Sam']);
    expect((await friends(leo)).friends).toEqual([]);
    expect((await removeFriend(mia, leoAsFriend.friendId)).status).toBe(204);
    expect((await removeFriend(leo, await newestIdNamed('Mia'))).status).toBe(204);
    await expectError(await removeFriend(mia, 'not-an-id'), 400, 'VALIDATION_FAILED');
    expect((await friends(sam)).friends.map((friend) => friend.chatName)).toEqual(['Mia']);
  });

  it('answers FRIEND_LIMIT_REACHED when either Account already has 200 Friends, and keeps the link', async () => {
    const full = await signInNamed('Fullsender');
    await giveFriends(await newestIdNamed('Fullsender'), 200);
    const leo = await signInNamed('Leo');
    const toFull = await makeLink(full);
    const fromLeo = await makeLink(leo);

    await expectError(await accept(leo, toFull.code), 409, 'FRIEND_LIMIT_REACHED');
    await expectError(await accept(full, fromLeo.code), 409, 'FRIEND_LIMIT_REACHED');

    expect((await friends(leo)).friends).toEqual([]);
    expect((await readLink(leo, toFull.code)).status).toBe(200);
    expect((await readLink(full, fromLeo.code)).status).toBe(200);
    expect((await friends(full)).friends).toHaveLength(200);
    const roomy = await signInNamed('Roomy');
    await giveFriends(await newestIdNamed('Roomy'), 199);
    expect((await accept(roomy, fromLeo.code)).status).toBe(200);
    expect((await friends(roomy)).friends).toHaveLength(200);
  });

  it('answers RATE_LIMITED to the 21st Friend link one Account makes in a day', async () => {
    const mia = await signInNamed('Mia');
    for (let link = 1; link <= 20; link += 1) await makeLink(mia);

    await expectError(await call('POST', '/v1/friend-links', mia), 429, 'RATE_LIMITED');

    expect(await openLinks(mia)).toHaveLength(20);
  });

  it('answers RATE_LIMITED to the 61st Friend link read by one Account in an hour', async () => {
    const { code } = await makeLink(await signInNamed('Mia'));
    const leo = await signInNamed('Leo');
    for (let read = 1; read <= 60; read += 1) expect((await readLink(leo, code)).status).toBe(200);

    await expectError(await readLink(leo, code), 429, 'RATE_LIMITED');
  });

  it('answers RATE_LIMITED to the 31st accept, decline or removal by one Account in an hour', async () => {
    const mia = await signInNamed('Mia');
    const leo = await signInNamed('Leo');
    const leoId = (await befriend(leo, mia)).friendId;
    for (let action = 2; action <= 15; action += 1) {
      expect((await removeFriend(mia, leoId)).status).toBe(204);
    }
    for (let action = 16; action <= 30; action += 1) {
      expect((await decline(mia, 'abcdefgh')).status).toBe(404);
    }

    await expectError(await accept(mia, (await makeLink(leo)).code), 429, 'RATE_LIMITED');
    await expectError(await decline(mia, 'abcdefgh'), 429, 'RATE_LIMITED');
    await expectError(await removeFriend(mia, leoId), 429, 'RATE_LIMITED');
    expect((await befriend(mia, leo)).chatName).toBe('Mia');
  });

  it('drops a deleted Account from its Friends’ lists and deletes its links', async () => {
    const mia = await signInNamed('Mia');
    const leo = await signInNamed('Leo');
    expect((await accept(leo, (await makeLink(mia)).code)).status).toBe(200);
    const { code } = await makeLink(mia);

    expect((await call('DELETE', '/v1/me', mia)).status).toBe(204);

    expect((await friends(leo)).friends).toEqual([]);
    await expectError(await readLink(leo, code), 404, 'FRIEND_LINK_NOT_FOUND');
    expect(await prisma.friendLink.count({ where: { code } })).toBe(0);
  });

  it('answers NOT_SIGNED_IN to a Guest on every friends route', async () => {
    const { code } = await makeLink(await signInNamed('Mia'));

    for (const response of [
      await call('POST', '/v1/friend-links'),
      await readLink(undefined, code),
      await accept(undefined, code),
      await decline(undefined, code),
      await call('GET', '/v1/me/friend-links'),
      await cancel(undefined, code),
      await call('GET', '/v1/me/friends'),
      await removeFriend(undefined, '0190e1f4-0000-7000-8000-000000000000'),
    ]) {
      await expectError(response, 401, 'NOT_SIGNED_IN');
    }
  });

  it('logs and counts each friend action with the Account ID only, never a code, a Friend or a chat name', async () => {
    const mia = await signInNamed('Secretmia');
    const leo = await signInNamed('Secretleo');
    let code = '';
    const codes: string[] = [];
    let friendId = '';
    const lines = await captureLogs(async () => {
      code = (await makeLink(mia)).code;
      expect((await readLink(leo, code)).status).toBe(200);
      const accepted = await accept(leo, code);
      friendId = ((await accepted.json()) as { data: { friend: Friend } }).data.friend.friendId;
      const declined = (await makeLink(mia)).code;
      expect((await decline(leo, declined)).status).toBe(204);
      const cancelled = (await makeLink(mia)).code;
      expect((await cancel(mia, cancelled)).status).toBe(204);
      expect((await removeFriend(leo, friendId)).status).toBe(204);
      codes.push(code, declined, cancelled);
    });

    const actions = lines.filter((line) => line.event === 'friend-action');
    expect(actions.map((line) => line.action)).toEqual([
      'link-created',
      'accepted',
      'link-created',
      'declined',
      'link-created',
      'link-cancelled',
      'removed',
    ]);
    for (const line of actions) {
      const { level, pid, timestamp, context, requestId, ...fields } = line;
      expect({ level, context, requestId }).toEqual({
        level: 'log',
        context: 'Friends',
        requestId: expect.any(String),
      });
      expect([pid, timestamp]).not.toContain(undefined);
      expect(Object.keys(fields).sort()).toEqual(['action', 'event', 'userId']);
    }
    const miaId = actions[0]?.userId;
    expect(actions[1]?.userId).not.toBe(miaId);
    expect(actions[6]?.userId).not.toBe(friendId);
    expect(JSON.stringify(lines.filter((line) => line.userId !== friendId))).not.toContain(
      friendId,
    );
    const everything = JSON.stringify(lines);
    for (const secret of [...codes, 'Secretmia', 'Secretleo', '@example.com']) {
      expect(everything).not.toContain(secret);
    }
    const metrics = await (await fetch(metricsUrl)).text();
    expect(metrics).toMatch(/wgp_friend_actions_total\{action="link-created"\} [1-9]/);
    for (const action of ['accepted', 'declined', 'link-cancelled', 'removed']) {
      expect(metrics).toMatch(new RegExp(`wgp_friend_actions_total\\{action="${action}"\\} [1-9]`));
    }
  });

  it('answers 404 NOT_FOUND on every friends route while FRIEND_ROOMS is off', async () => {
    const { code } = await makeLink(await signInNamed('Mia'));
    const cookie = await signInNamed('Leo');
    let off: INestApplication | undefined;
    try {
      off = await createApp(
        testEnv(api.postgres.getConnectionUri(), api.redis.getConnectionUrl(), {
          RESEND_BASE_URL: resend.url,
          ...resendEnv,
        }),
      );
      await off.listen(0);
      const baseUrl = await off.getUrl();
      for (const [method, path] of [
        ['POST', '/v1/friend-links'],
        ['GET', `/v1/friend-links/${code}`],
        ['POST', `/v1/friend-links/${code}/accept`],
        ['POST', `/v1/friend-links/${code}/decline`],
        ['GET', '/v1/me/friend-links'],
        ['DELETE', `/v1/me/friend-links/${code}`],
        ['GET', '/v1/me/friends'],
        ['DELETE', '/v1/me/friends/0190e1f4-0000-7000-8000-000000000000'],
      ] as const) {
        await expectError(await call(method, path, cookie, undefined, baseUrl), 404, 'NOT_FOUND');
      }
    } finally {
      await off?.close();
    }
  });
});
