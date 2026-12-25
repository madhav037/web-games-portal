import type { INestApplication } from '@nestjs/common';
import { applyMigrations, createPrismaClient, type PrismaClient } from '@wgp/db';
import { syncFeed } from '@wgp/worker/feed-sync';
import { PLAYGAMA, playgamaAdapter } from '@wgp/worker/playgama-source';
import playgamaSample from '@wgp/worker/playgama-sample' with { type: 'json' };
import { captureLogs } from '@wgp/observability/testing';
import { Redis } from 'ioredis';
import { createHmac, randomBytes, randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { startFakeCloudflareTurn } from '../../../infra/ci/fake-cloudflare-turn.mjs';
import { type FakeResend, startFakeResend } from '../../../infra/ci/fake-resend.mjs';
import { createApp } from '../src/app.js';
import { signInByEmail } from './sign-in.js';
import { type StartedApi, startApi, testEnv, webOrigin } from './start-api.js';

interface Member {
  memberId: string;
  chatName: string;
  owner: boolean;
  you: boolean;
  blocked: boolean;
}

interface RoomView {
  code: string;
  gameSlug: string;
  status: 'open' | 'closed';
  member: boolean;
  owner: boolean;
  removed: boolean;
  chatName: string | null;
  members: Member[];
  voiceEnabled: boolean;
  voice: string[];
}

interface VoiceSeat {
  iceServers: unknown[];
  iceTransportPolicy: 'all' | 'relay';
  peers: string[];
  seatSeconds: number;
}

interface ChatMessage {
  id: string;
  memberId: string;
  chatName: string;
  body: string;
  sentAt: string;
}

interface MessagePage {
  data: ChatMessage[];
  meta: { nextCursor: string | null };
}

const codePattern = /^[a-hjkmnp-z2-9]{8}$/;
const realtimeUrl = 'http://localhost:3008';

describe('Friend rooms over HTTP', () => {
  let api: StartedApi;
  let prisma: PrismaClient;
  let resend: FakeResend;
  let redis: Redis;
  let nextIp = 1;
  let nextEmail = 1;

  const freshIp = () => `192.0.2.${nextIp++}`;

  function call(method: string, path: string, cookie?: string, body?: unknown, baseUrl?: string) {
    return fetch(`${baseUrl ?? api.baseUrl}${path}`, {
      method,
      headers: {
        'x-forwarded-for': freshIp(),
        origin: webOrigin,
        ...(body === undefined ? {} : { 'content-type': 'application/json' }),
        ...(cookie ? { cookie } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  }

  const signIn = () => signInByEmail(call, resend, `friend${nextEmail++}@example.com`);

  async function signInNamed(chatName: string): Promise<string> {
    const cookie = await signIn();
    expect((await call('PUT', '/v1/me/chat-name', cookie, { chatName })).status).toBe(204);
    return cookie;
  }

  async function makeRoom(cookie: string, gameSlug = 'golf-orbit'): Promise<string> {
    const response = await call('POST', '/v1/rooms', cookie, { gameSlug });
    expect(response.status).toBe(201);
    return ((await response.json()) as { data: { code: string } }).data.code;
  }

  async function view(cookie: string, code: string): Promise<RoomView> {
    const response = await call('GET', `/v1/rooms/${code}/me`, cookie);
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('private, no-store');
    return ((await response.json()) as { data: RoomView }).data;
  }

  const join = (cookie: string | undefined, code: string) =>
    call('POST', `/v1/rooms/${code}/members`, cookie);

  const send = (cookie: string | undefined, code: string, body: unknown) =>
    call('POST', `/v1/rooms/${code}/messages`, cookie, { body });

  async function list(cookie: string, code: string, query = ''): Promise<MessagePage> {
    const response = await call('GET', `/v1/rooms/${code}/messages${query}`, cookie);
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('private, no-store');
    return (await response.json()) as MessagePage;
  }

  async function roomWithFriend(): Promise<{ owner: string; friend: string; code: string }> {
    const owner = await signInNamed('Mia');
    const code = await makeRoom(owner);
    const friend = await signInNamed('Leo');
    expect((await join(friend, code)).status).toBe(200);
    return { owner, friend, code };
  }

  async function published(
    during: () => Promise<void>,
    count = 1,
  ): Promise<Record<string, unknown>[]> {
    const subscriber = new Redis(api.redis.getConnectionUrl());
    const events: Record<string, unknown>[] = [];
    try {
      subscriber.on('message', (_channel: string, raw: string) => {
        events.push(JSON.parse(raw) as Record<string, unknown>);
      });
      await subscriber.subscribe('rooms:v1');
      await during();
      await expect.poll(() => events.length).toBeGreaterThanOrEqual(count);
      return events;
    } finally {
      subscriber.disconnect();
    }
  }

  beforeAll(async () => {
    resend = await startFakeResend();
    api = await startApi([], {
      env: {
        FRIEND_ROOMS: 'on',
        RESEND_BASE_URL: resend.url,
        RESEND_API_KEY: 're_test_fake',
        RESEND_FROM: 'playnest <sign-in@example.com>',
        REALTIME_PUBLIC_URL: realtimeUrl,
        ROOM_VOICE: 'on',
      },
    });
    redis = new Redis(api.redis.getConnectionUrl());
    const databaseUrl = api.postgres.getConnectionUri();
    applyMigrations(databaseUrl);
    prisma = createPrismaClient(databaseUrl);
    await syncFeed(
      prisma,
      PLAYGAMA,
      playgamaAdapter(async () => playgamaSample),
    );
    await prisma.game.update({
      where: { slug: 'sudoku-online' },
      data: { status: 'hidden', hiddenReason: 'manual' },
    });
  });

  afterAll(async () => {
    redis?.disconnect();
    await prisma?.$disconnect();
    await api?.stop();
    await resend?.stop();
  });

  it('makes a room for an active Game with the creator as owner and first member', async () => {
    const cookie = await signInNamed('Mia');

    const response = await call('POST', '/v1/rooms', cookie, { gameSlug: 'golf-orbit' });

    expect(response.status).toBe(201);
    expect(response.headers.get('cache-control')).toBe('private, no-store');
    const { data } = (await response.json()) as { data: { code: string; url: string } };
    expect(data.code).toMatch(codePattern);
    expect(data.url).toBe(`${webOrigin}/r/${data.code}`);
    const room = await view(cookie, data.code);
    expect(room).toMatchObject({
      code: data.code,
      gameSlug: 'golf-orbit',
      status: 'open',
      member: true,
      owner: true,
      removed: false,
      chatName: 'Mia',
    });
    expect(room.members).toEqual([
      { memberId: expect.any(String), chatName: 'Mia', owner: true, you: true, blocked: false },
    ]);
  });

  it('makes a room before the owner has a chat name, listing them once they pick one', async () => {
    const cookie = await signIn();
    const code = await makeRoom(cookie);

    expect(await view(cookie, code)).toMatchObject({ member: true, chatName: null, members: [] });
    expect((await call('PUT', '/v1/me/chat-name', cookie, { chatName: 'Ava' })).status).toBe(204);
    expect((await view(cookie, code)).members).toEqual([
      { memberId: expect.any(String), chatName: 'Ava', owner: true, you: true, blocked: false },
    ]);
  });

  it('answers NOT_SIGNED_IN to a Guest making a room', async () => {
    const response = await call('POST', '/v1/rooms', undefined, { gameSlug: 'golf-orbit' });

    expect(response.status).toBe(401);
    expect(await response.json()).toMatchObject({ error: { code: 'NOT_SIGNED_IN' } });
  });

  it('answers GAME_NOT_FOUND for a Hidden or unknown Game', async () => {
    const cookie = await signIn();
    for (const gameSlug of ['sudoku-online', 'no-such-game']) {
      const response = await call('POST', '/v1/rooms', cookie, { gameSlug });

      expect(response.status).toBe(404);
      expect(await response.json()).toMatchObject({ error: { code: 'GAME_NOT_FOUND' } });
    }
  });

  it('reads a room publicly in any letter case, and answers ROOM_NOT_FOUND to an unknown code', async () => {
    const code = await makeRoom(await signIn());

    for (const asTyped of [code, code.toUpperCase()]) {
      const response = await call('GET', `/v1/rooms/${asTyped}`);

      expect(response.status).toBe(200);
      expect(response.headers.get('cache-control')).toMatch(/^public/);
      expect(await response.json()).toEqual({
        data: { code, gameSlug: 'golf-orbit', status: 'open' },
      });
    }
    for (const unknown of ['abcdefgh', 'short', 'o0l1io0l']) {
      const response = await call('GET', `/v1/rooms/${unknown}`);

      expect(response.status).toBe(404);
      expect(await response.json()).toMatchObject({ error: { code: 'ROOM_NOT_FOUND' } });
    }
  });

  it('lets a named friend join once, and joining again changes nothing', async () => {
    const owner = await signInNamed('Mia');
    const code = await makeRoom(owner);
    const friend = await signInNamed('Leo');

    expect(await view(friend, code)).toMatchObject({ member: false, owner: false, members: [] });
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const joined = await join(friend, code.toUpperCase());
      expect(joined.status).toBe(200);
      expect(((await joined.json()) as { data: RoomView }).data).toMatchObject({
        member: true,
        owner: false,
      });
    }

    const mia = { memberId: expect.any(String), chatName: 'Mia', owner: true };
    const leo = { memberId: expect.any(String), chatName: 'Leo', owner: false };
    expect((await view(friend, code)).members).toEqual([
      { ...mia, you: false, blocked: false },
      { ...leo, you: true, blocked: false },
    ]);
    expect((await view(owner, code)).members).toEqual([
      { ...mia, you: true, blocked: false },
      { ...leo, you: false, blocked: false },
    ]);
  });

  it('answers CHAT_NAME_REQUIRED to a friend without a chat name', async () => {
    const code = await makeRoom(await signIn());

    const response = await join(await signIn(), code);

    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({ error: { code: 'CHAT_NAME_REQUIRED' } });
  });

  it('answers ROOM_FULL to the 9th member and lets the 8 already in rejoin', async () => {
    const owner = await signInNamed('Owner');
    const code = await makeRoom(owner);
    const friends: string[] = [];
    for (let friend = 1; friend <= 7; friend += 1) {
      friends.push(await signInNamed(`Friend ${friend}`));
      expect((await join(friends.at(-1), code)).status).toBe(200);
    }

    const ninth = await join(await signInNamed('Ninth'), code);

    expect(ninth.status).toBe(409);
    expect(await ninth.json()).toMatchObject({ error: { code: 'ROOM_FULL' } });
    expect((await join(friends[0], code)).status).toBe(200);
    expect((await view(owner, code)).members).toHaveLength(8);
  });

  it('answers NOT_SIGNED_IN to a Guest reading or joining a room, and ROOM_NOT_FOUND to an unknown room', async () => {
    const code = await makeRoom(await signIn());

    for (const response of [
      await call('GET', `/v1/rooms/${code}/me`),
      await join(undefined, code),
    ]) {
      expect(response.status).toBe(401);
      expect(await response.json()).toMatchObject({ error: { code: 'NOT_SIGNED_IN' } });
    }
    const named = await signInNamed('Sam');
    for (const response of [
      await call('GET', '/v1/rooms/abcdefgh/me', named),
      await join(named, 'abcdefgh'),
    ]) {
      expect(response.status).toBe(404);
      expect(await response.json()).toMatchObject({ error: { code: 'ROOM_NOT_FOUND' } });
    }
  });

  it('keeps a chat name of 2 to 20 letters, digits, spaces, - or _, trimmed', async () => {
    const cookie = await signIn();
    const code = await makeRoom(cookie);

    expect(
      (await call('PUT', '/v1/me/chat-name', cookie, { chatName: '  Leo_the-2nd ' })).status,
    ).toBe(204);
    expect((await view(cookie, code)).chatName).toBe('Leo_the-2nd');
    for (const chatName of ['L', 'x'.repeat(21), 'leo@example.com', 'Léo', '<b>', 42, '']) {
      const response = await call('PUT', '/v1/me/chat-name', cookie, { chatName });

      expect(response.status).toBe(400);
      expect(await response.json()).toMatchObject({ error: { code: 'VALIDATION_FAILED' } });
    }
    expect((await view(cookie, code)).chatName).toBe('Leo_the-2nd');
  });

  it('tells the rooms a member is in, and only those, that the chat name changed', async () => {
    const { owner, friend, code } = await roomWithFriend();
    const left = await makeRoom(owner);
    expect((await join(friend, left)).status).toBe(200);
    expect((await call('DELETE', `/v1/rooms/${left}/members/me`, friend)).status).toBe(204);
    const friendId = await memberIdOf(friend, code);
    const shared = await prisma.room.findUniqueOrThrow({ where: { code } });

    const events = await published(async () => {
      expect((await call('PUT', '/v1/me/chat-name', friend, { chatName: 'Robby' })).status).toBe(
        204,
      );
    });

    expect(events).toEqual([
      { v: 1, type: 'member-renamed', roomId: shared.id, memberId: friendId },
    ]);
  });

  it('answers NOT_SIGNED_IN to a Guest setting a chat name', async () => {
    const response = await call('PUT', '/v1/me/chat-name', undefined, { chatName: 'Guest' });

    expect(response.status).toBe(401);
  });

  it('logs each room action with the request ID, Account ID, room ID and action only', async () => {
    const owner = await signInNamed('Secretname');
    const friend = await signInNamed('Othername');
    let code = '';

    const lines = await captureLogs(async () => {
      code = await makeRoom(owner);
      expect((await join(friend, code)).status).toBe(200);
      expect((await send(friend, code, 'Secretmessage')).status).toBe(201);
    });

    const room = await prisma.room.findUniqueOrThrow({ where: { code } });
    const actions = lines.filter((line) => line.event === 'room-action');
    expect(actions.map((line) => line.action)).toEqual(['create', 'join', 'message']);
    for (const line of actions) {
      const { level, pid, timestamp, context, requestId, ...fields } = line;
      expect({ level, context, requestId }).toEqual({
        level: 'log',
        context: 'Rooms',
        requestId: expect.any(String),
      });
      expect([pid, timestamp]).not.toContain(undefined);
      expect(Object.keys(fields).sort()).toEqual(['action', 'event', 'roomId', 'userId']);
      expect(fields).toMatchObject({ roomId: room.id, userId: expect.any(String) });
    }
    const logged = JSON.stringify(lines);
    for (const secret of ['Secretname', 'Othername', 'Secretmessage', '@example.com']) {
      expect(logged).not.toContain(secret);
    }
  });

  it('stores a trimmed message from a member and lists it to every member, newest first', async () => {
    const { owner, friend, code } = await roomWithFriend();

    const sent = await send(friend, code, '  hi Mia  ');

    expect(sent.status).toBe(201);
    expect(sent.headers.get('cache-control')).toBe('private, no-store');
    const { data: message } = (await sent.json()) as { data: ChatMessage };
    expect(message).toEqual({
      id: expect.any(String),
      memberId: expect.any(String),
      chatName: 'Leo',
      body: 'hi Mia',
      sentAt: expect.any(String),
    });
    expect((await send(owner, code, 'hi Leo')).status).toBe(201);
    for (const cookie of [owner, friend]) {
      const page = await list(cookie, code);
      expect(page.data.map(({ chatName, body }) => [chatName, body])).toEqual([
        ['Mia', 'hi Leo'],
        ['Leo', 'hi Mia'],
      ]);
      expect(page.meta.nextCursor).toBeNull();
    }
    const room = await prisma.room.findUniqueOrThrow({ where: { code } });
    expect(room.lastMessageAt).not.toBeNull();
  });

  it('pages back with before and catches up with after', async () => {
    const { owner, friend, code } = await roomWithFriend();
    for (const body of ['one', 'two', 'three', 'four', 'five']) {
      expect((await send(friend, code, body)).status).toBe(201);
    }

    const first = await list(owner, code, '?limit=2');
    expect(first.data.map(({ body }) => body)).toEqual(['five', 'four']);
    expect(first.meta.nextCursor).toBe(first.data[1]?.id);
    const second = await list(owner, code, `?limit=2&before=${first.meta.nextCursor}`);
    expect(second.data.map(({ body }) => body)).toEqual(['three', 'two']);
    const last = await list(owner, code, `?limit=2&before=${second.meta.nextCursor}`);
    expect(last.data.map(({ body }) => body)).toEqual(['one']);
    expect(last.meta.nextCursor).toBeNull();

    const two = second.data[1]?.id;
    const newer = await list(owner, code, `?after=${two}`);
    expect(newer.data.map(({ body }) => body)).toEqual(['five', 'four', 'three']);
    expect(newer.meta.nextCursor).toBeNull();
    const newerPaged = await list(owner, code, `?after=${two}&limit=2`);
    expect(newerPaged.data.map(({ body }) => body)).toEqual(['five', 'four']);
    const rest = await list(
      owner,
      code,
      `?after=${two}&limit=2&before=${newerPaged.meta.nextCursor}`,
    );
    expect(rest.data.map(({ body }) => body)).toEqual(['three']);
    expect(rest.meta.nextCursor).toBeNull();

    for (const query of ['?before=nope', '?after=1', '?limit=0', '?limit=101']) {
      const response = await call('GET', `/v1/rooms/${code}/messages${query}`, owner);
      expect(response.status).toBe(400);
      expect(await response.json()).toMatchObject({ error: { code: 'VALIDATION_FAILED' } });
    }
  });

  it('refuses a message that is empty after trimming, over 500 characters or not text', async () => {
    const { friend, code } = await roomWithFriend();

    for (const body of ['', '   ', 'x'.repeat(501), 42, null]) {
      const response = await send(friend, code, body);

      expect(response.status).toBe(400);
      expect(await response.json()).toMatchObject({ error: { code: 'VALIDATION_FAILED' } });
    }
    expect((await send(friend, code, 'x'.repeat(500))).status).toBe(201);
    expect((await list(friend, code)).data).toHaveLength(1);
  });

  it('keeps messages and the realtime ticket to members: 401 for a Guest, 403 for anyone else', async () => {
    const { code } = await roomWithFriend();
    const stranger = await signInNamed('Sam');
    const routes = [
      ['GET', `/v1/rooms/${code}/messages`, undefined],
      ['POST', `/v1/rooms/${code}/messages`, { body: 'hello' }],
      ['POST', `/v1/rooms/${code}/ticket`, undefined],
    ] as const;

    for (const [method, path, body] of routes) {
      const guest = await call(method, path, undefined, body);
      expect(guest.status).toBe(401);
      expect(await guest.json()).toMatchObject({ error: { code: 'NOT_SIGNED_IN' } });

      const outsider = await call(method, path, stranger, body);
      expect(outsider.status).toBe(403);
      expect(await outsider.json()).toMatchObject({ error: { code: 'NOT_ROOM_MEMBER' } });

      const unknown = await call(method, path.replace(code, 'abcdefgh'), stranger, body);
      expect(unknown.status).toBe(404);
    }
  });

  it('answers CHAT_NAME_REQUIRED to a member sending before picking a chat name', async () => {
    const owner = await signIn();
    const code = await makeRoom(owner);

    const response = await send(owner, code, 'hello');

    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({ error: { code: 'CHAT_NAME_REQUIRED' } });
  });

  it('hands a member a one-minute realtime ticket for the room and the realtime address', async () => {
    const { friend, code } = await roomWithFriend();
    const room = await prisma.room.findUniqueOrThrow({ where: { code } });

    const response = await call('POST', `/v1/rooms/${code}/ticket`, friend);

    expect(response.status).toBe(201);
    expect(response.headers.get('cache-control')).toBe('private, no-store');
    const { data } = (await response.json()) as { data: { ticket: string; url: string } };
    expect(data.url).toBe(realtimeUrl);
    expect(data.ticket).toMatch(/^[A-Za-z0-9_-]{43}$/);
    const key = `rooms:ticket:${data.ticket}`;
    const stored = JSON.parse((await redis.get(key)) ?? 'null') as unknown;
    const friendId = (await view(friend, code)).members.find((member) => member.you)?.memberId;
    expect(stored).toEqual({ roomId: room.id, userId: friendId });
    expect(await redis.ttl(key)).toBeGreaterThan(55);
    expect(await redis.ttl(key)).toBeLessThanOrEqual(60);
  });

  it('voids the unused realtime tickets of a member who is removed, leaves or logs out everywhere', async () => {
    const ticketOf = async (cookie: string, path: string) => {
      const response = await call('POST', path, cookie);
      expect(response.status).toBe(201);
      return `rooms:ticket:${((await response.json()) as { data: { ticket: string } }).data.ticket}`;
    };

    const removed = await roomWithFriend();
    const heldByRemoved = await ticketOf(removed.friend, `/v1/rooms/${removed.code}/ticket`);
    const friendId = await memberIdOf(removed.friend, removed.code);
    expect((await remove(removed.owner, removed.code, friendId)).status).toBe(204);
    expect(await redis.exists(heldByRemoved)).toBe(0);

    const left = await roomWithFriend();
    const heldByLeaver = await ticketOf(left.friend, `/v1/rooms/${left.code}/ticket`);
    const keptByOwner = await ticketOf(left.owner, `/v1/rooms/${left.code}/ticket`);
    expect((await leave(left.friend, left.code)).status).toBe(204);
    expect(await redis.exists(heldByLeaver)).toBe(0);
    expect(await redis.exists(keptByOwner)).toBe(1);

    const signedOut = await roomWithFriend();
    const roomTicket = await ticketOf(signedOut.friend, `/v1/rooms/${signedOut.code}/ticket`);
    const accountTicket = await ticketOf(signedOut.friend, '/v1/me/realtime-ticket');
    expect((await call('POST', '/v1/auth/sign-out-everywhere', signedOut.friend)).status).toBe(204);
    expect(await redis.exists(roomTicket, accountTicket)).toBe(0);
  });

  it('publishes each stored message and each join on rooms:v1 as plain versioned JSON', async () => {
    const owner = await signInNamed('Mia');
    const code = await makeRoom(owner);
    const room = await prisma.room.findUniqueOrThrow({ where: { code } });
    const friend = await signInNamed('Leo');

    const joined = await published(async () => {
      expect((await join(friend, code)).status).toBe(200);
    });
    const friendId = (await view(friend, code)).members.find((member) => member.you)?.memberId;
    expect(joined).toEqual([{ v: 1, type: 'member-joined', roomId: room.id, memberId: friendId }]);

    let message: ChatMessage | undefined;
    const sent = await published(async () => {
      message = ((await (await send(friend, code, 'hello')).json()) as { data: ChatMessage }).data;
    });
    expect(sent).toEqual([{ v: 1, type: 'message', roomId: room.id, message, hiddenFrom: [] }]);

    const again = await published(async () => {
      expect((await join(friend, code)).status).toBe(200);
      expect((await send(owner, code, 'after a no-op join')).status).toBe(201);
    });
    expect(again.map((event) => event.type)).toEqual(['message']);
  });

  it('refuses a link, contact details or an image with MESSAGE_BLOCKED and its reason, storing and publishing nothing', async () => {
    const { friend, code } = await roomWithFriend();

    const events = await published(async () => {
      for (const [body, reason] of [
        ['come play at www.blockblast.io', 'link'],
        ['leo@example.com', 'contact'],
        ['call me 555 123 4567', 'contact'],
        ['look cat.png', 'image'],
      ] as const) {
        const response = await send(friend, code, body);

        expect(response.status).toBe(422);
        expect(await response.json()).toMatchObject({
          error: { code: 'MESSAGE_BLOCKED', details: [{ field: 'body', message: reason }] },
        });
      }
      expect((await send(friend, code, 'meet at 10:30, I scored 3.5')).status).toBe(201);
    });

    expect(events.map((event) => event.type)).toEqual(['message']);
    expect((await list(friend, code)).data.map(({ body }) => body)).toEqual([
      'meet at 10:30, I scored 3.5',
    ]);
  });

  it('stores and publishes a message with swear words masked and control characters removed', async () => {
    const { owner, friend, code } = await roomWithFriend();

    const events = await published(async () => {
      const response = await send(friend, code, 'what the\u0007 fuck, f.u.c.k');
      expect(response.status).toBe(201);
      expect(((await response.json()) as { data: ChatMessage }).data.body).toBe(
        'what the ****, *******',
      );
    });

    expect(events).toMatchObject([{ message: { body: 'what the ****, *******' } }]);
    expect((await list(owner, code)).data.map(({ body }) => body)).toEqual([
      'what the ****, *******',
    ]);
    const empty = await send(friend, code, '\u0007\u0000');
    expect(empty.status).toBe(400);
    expect(await empty.json()).toMatchObject({ error: { code: 'VALIDATION_FAILED' } });
  });

  it('answers RATE_LIMITED to the 6th message from one Account in 10 seconds and stores 5', async () => {
    const { owner, friend, code } = await roomWithFriend();
    for (let message = 1; message <= 5; message += 1) {
      expect((await send(friend, code, `message ${message}`)).status).toBe(201);
    }

    const sixth = await send(friend, code, 'message 6');

    expect(sixth.status).toBe(429);
    expect(await sixth.json()).toMatchObject({ error: { code: 'RATE_LIMITED' } });
    expect((await send(owner, code, 'the owner still can')).status).toBe(201);
    expect((await list(owner, code)).data).toHaveLength(6);
  });

  it('answers RATE_LIMITED to the 11th room one Account makes in an hour', async () => {
    const cookie = await signInNamed('Maker');
    for (let room = 1; room <= 10; room += 1) await makeRoom(cookie);

    const eleventh = await call('POST', '/v1/rooms', cookie, { gameSlug: 'golf-orbit' });

    expect(eleventh.status).toBe(429);
    expect(await eleventh.json()).toMatchObject({ error: { code: 'RATE_LIMITED' } });
    const user = await prisma.user.findFirstOrThrow({ where: { chatName: 'Maker' } });
    expect(await prisma.room.count({ where: { ownerUserId: user.id } })).toBe(10);
  });

  it('answers RATE_LIMITED to the 31st join from one Account in an hour', async () => {
    const code = await makeRoom(await signInNamed('Host'));
    const friend = await signInNamed('Joiner');
    for (let attempt = 1; attempt <= 30; attempt += 1) {
      expect((await join(friend, code)).status).toBe(200);
    }

    const thirtyFirst = await join(friend, code);

    expect(thirtyFirst.status).toBe(429);
    expect(await thirtyFirst.json()).toMatchObject({ error: { code: 'RATE_LIMITED' } });
  });

  it('refuses a chat name with a swear word or contact details', async () => {
    const cookie = await signInNamed('Fine Name');

    for (const chatName of ['Shit Head', 'B1tch', 'Leo 5551234567', 'leo@example.com']) {
      const response = await call('PUT', '/v1/me/chat-name', cookie, { chatName });

      expect(response.status).toBe(400);
      expect(await response.json()).toMatchObject({
        error: { code: 'VALIDATION_FAILED', details: [{ field: 'chatName' }] },
      });
    }
    const code = await makeRoom(cookie);
    expect((await view(cookie, code)).chatName).toBe('Fine Name');
  });

  const leave = (cookie: string | undefined, code: string) =>
    call('DELETE', `/v1/rooms/${code}/members/me`, cookie);

  const remove = (cookie: string | undefined, code: string, memberId: string) =>
    call('DELETE', `/v1/rooms/${code}/members/${memberId}`, cookie);

  async function memberIdOf(cookie: string, code: string): Promise<string> {
    const id = (await view(cookie, code)).members.find((member) => member.you)?.memberId;
    expect(id).toEqual(expect.any(String));
    return id ?? '';
  }

  async function expectError(response: Response, status: number, code: string): Promise<void> {
    expect(response.status).toBe(status);
    expect(await response.json()).toMatchObject({ error: { code } });
  }

  it('lets a member leave, stop reading the room, and join again through the link', async () => {
    const { owner, friend, code } = await roomWithFriend();

    const left = await leave(friend, code);

    expect(left.status).toBe(204);
    expect(left.headers.get('cache-control')).toBe('private, no-store');
    expect(await view(friend, code)).toMatchObject({ member: false, removed: false, members: [] });
    expect((await view(owner, code)).members.map((member) => member.chatName)).toEqual(['Mia']);
    await expectError(await send(friend, code, 'still here?'), 403, 'NOT_ROOM_MEMBER');
    await expectError(await leave(friend, code), 403, 'NOT_ROOM_MEMBER');
    expect((await join(friend, code)).status).toBe(200);
    expect((await view(owner, code)).members.map((member) => member.chatName)).toEqual([
      'Mia',
      'Leo',
    ]);
  });

  it('hands the room to the earliest-joined member when the owner leaves, and the last one out closes it', async () => {
    const owner = await signInNamed('Mia');
    const code = await makeRoom(owner);
    const first = await signInNamed('Leo');
    const second = await signInNamed('Ava');
    expect((await join(first, code)).status).toBe(200);
    expect((await join(second, code)).status).toBe(200);
    const room = await prisma.room.findUniqueOrThrow({ where: { code } });
    const [ownerId, firstId] = [await memberIdOf(owner, code), await memberIdOf(first, code)];

    const handedOver = await published(async () => {
      expect((await leave(owner, code)).status).toBe(204);
    }, 2);

    expect(handedOver).toEqual([
      { v: 1, type: 'member-left', roomId: room.id, memberId: ownerId },
      { v: 1, type: 'owner-changed', roomId: room.id, ownerId: firstId },
    ]);
    expect(await view(first, code)).toMatchObject({ owner: true, status: 'open' });
    expect((await view(second, code)).members).toEqual([
      { memberId: firstId, chatName: 'Leo', owner: true, you: false, blocked: false },
      { memberId: expect.any(String), chatName: 'Ava', owner: false, you: true, blocked: false },
    ]);

    expect((await leave(first, code)).status).toBe(204);
    expect(await view(second, code)).toMatchObject({ owner: true, status: 'open' });
    const secondId = await memberIdOf(second, code);
    const closed = await published(async () => {
      expect((await leave(second, code)).status).toBe(204);
    }, 2);

    expect(closed).toEqual([
      { v: 1, type: 'member-left', roomId: room.id, memberId: secondId },
      { v: 1, type: 'room-closed', roomId: room.id },
    ]);
    expect(await view(owner, code)).toMatchObject({ status: 'closed', member: false });
    expect((await prisma.room.findUniqueOrThrow({ where: { code } })).closedAt).not.toBeNull();
  });

  it('refuses joins to a closed room, and messages and tickets from members still in it', async () => {
    const { owner, friend, code } = await roomWithFriend();
    expect((await leave(friend, code)).status).toBe(204);
    expect((await leave(owner, code)).status).toBe(204);

    for (const cookie of [owner, friend, await signInNamed('Sam')]) {
      await expectError(await join(cookie, code), 410, 'ROOM_CLOSED');
    }

    const idle = await roomWithFriend();
    await prisma.room.update({ where: { code: idle.code }, data: { closedAt: new Date() } });
    expect(await view(idle.friend, idle.code)).toMatchObject({ status: 'closed' });
    await expectError(await send(idle.friend, idle.code, 'anyone?'), 410, 'ROOM_CLOSED');
    await expectError(
      await call('POST', `/v1/rooms/${idle.code}/ticket`, idle.friend),
      410,
      'ROOM_CLOSED',
    );
  });

  it('refuses a join that waited on the last member leaving, so a closed room never gains a member', async () => {
    const owner = await signInNamed('Mia');
    const code = await makeRoom(owner);
    const friend = await signInNamed('Leo');
    const room = await prisma.room.findUniqueOrThrow({ where: { code } });

    const { joining } = await prisma.$transaction(
      async (tx) => {
        await tx.$queryRaw`SELECT id FROM rooms WHERE id = ${room.id}::uuid FOR UPDATE`;
        const joining = join(friend, code);
        await expect
          .poll(
            async () =>
              (
                await prisma.$queryRaw<{ waiting: bigint }[]>`
                  SELECT count(*) AS waiting FROM pg_stat_activity
                  WHERE wait_event_type = 'Lock' AND query LIKE '%FOR UPDATE%'`
              )[0]?.waiting,
          )
          .toBe(1n);
        await tx.roomMember.updateMany({
          where: { roomId: room.id },
          data: { leftAt: new Date() },
        });
        await tx.room.update({ where: { id: room.id }, data: { closedAt: new Date() } });
        return { joining };
      },
      { timeout: 20_000 },
    );

    await expectError(await joining, 410, 'ROOM_CLOSED');
    expect(
      await prisma.roomMember.count({ where: { roomId: room.id, leftAt: null, removedAt: null } }),
    ).toBe(0);
  }, 30_000);

  it('lets the owner remove a member, who cannot read, send or rejoin through the same link', async () => {
    const { owner, friend, code } = await roomWithFriend();
    const room = await prisma.room.findUniqueOrThrow({ where: { code } });
    const friendId = await memberIdOf(friend, code);

    const events = await published(async () => {
      const removed = await remove(owner, code, friendId);
      expect(removed.status).toBe(204);
      expect(removed.headers.get('cache-control')).toBe('private, no-store');
    });

    expect(events).toEqual([{ v: 1, type: 'member-removed', roomId: room.id, memberId: friendId }]);
    expect((await view(owner, code)).members.map((member) => member.chatName)).toEqual(['Mia']);
    expect(await view(friend, code)).toMatchObject({ member: false, removed: true, members: [] });
    await expectError(await join(friend, code), 403, 'REMOVED_FROM_ROOM');
    await expectError(await send(friend, code, 'let me back'), 403, 'REMOVED_FROM_ROOM');
    await expectError(
      await call('GET', `/v1/rooms/${code}/messages`, friend),
      403,
      'REMOVED_FROM_ROOM',
    );
    await expectError(await leave(friend, code), 403, 'REMOVED_FROM_ROOM');
  });

  it('answers NOT_ROOM_OWNER to anyone but the owner removing, and refuses odd targets', async () => {
    const { owner, friend, code } = await roomWithFriend();
    const ownerId = await memberIdOf(owner, code);
    const friendId = await memberIdOf(friend, code);
    const stranger = await signInNamed('Sam');

    await expectError(await remove(friend, code, ownerId), 403, 'NOT_ROOM_OWNER');
    await expectError(await remove(stranger, code, friendId), 403, 'NOT_ROOM_OWNER');
    await expectError(await remove(undefined, code, friendId), 401, 'NOT_SIGNED_IN');
    await expectError(await remove(owner, code, ownerId), 400, 'VALIDATION_FAILED');
    await expectError(await remove(owner, code, 'not-a-uuid'), 400, 'VALIDATION_FAILED');
    await expectError(await remove(owner, code, randomUUID()), 403, 'NOT_ROOM_MEMBER');
    await expectError(await remove(owner, 'abcdefgh', friendId), 404, 'ROOM_NOT_FOUND');
    expect((await view(owner, code)).members).toHaveLength(2);
  });

  it('erases a deleted Account from chat: messages and memberships go, owned rooms pass on or close, and sockets hear at once', async () => {
    const { owner, friend, code } = await roomWithFriend();
    const alone = await makeRoom(owner);
    const host = await signInNamed('Ava');
    const hosted = await makeRoom(host);
    expect((await join(owner, hosted)).status).toBe(200);
    const removedFrom = await makeRoom(host);
    expect((await join(owner, removedFrom)).status).toBe(200);
    const [ownerId, friendId] = [await memberIdOf(owner, code), await memberIdOf(friend, code)];
    expect((await remove(host, removedFrom, ownerId)).status).toBe(204);
    expect((await send(owner, code, 'bye soon')).status).toBe(201);
    expect((await send(owner, hosted, 'hi Ava')).status).toBe(201);
    expect((await send(friend, code, 'see you')).status).toBe(201);
    const [shared, single, other] = await Promise.all(
      [code, alone, hosted].map((roomCode) =>
        prisma.room.findUniqueOrThrow({ where: { code: roomCode } }),
      ),
    );

    const events = await published(async () => {
      expect((await call('DELETE', '/v1/me', owner)).status).toBe(204);
    }, 7);

    expect(events).toHaveLength(7);
    expect(events).toEqual(
      expect.arrayContaining([
        { v: 1, type: 'member-left', roomId: shared?.id, memberId: ownerId },
        { v: 1, type: 'owner-changed', roomId: shared?.id, ownerId: friendId },
        { v: 1, type: 'member-left', roomId: single?.id, memberId: ownerId },
        { v: 1, type: 'room-closed', roomId: single?.id },
        { v: 1, type: 'member-left', roomId: other?.id, memberId: ownerId },
        { v: 1, type: 'messages-erased', roomId: shared?.id, memberId: ownerId },
        { v: 1, type: 'messages-erased', roomId: other?.id, memberId: ownerId },
      ]),
    );
    expect(await prisma.chatMessage.count({ where: { userId: ownerId } })).toBe(0);
    expect(await prisma.roomMember.count({ where: { userId: ownerId } })).toBe(0);
    expect(await prisma.user.findUniqueOrThrow({ where: { id: ownerId } })).toMatchObject({
      chatName: null,
      deletedAt: expect.any(Date),
    });
    expect(await view(friend, code)).toMatchObject({
      status: 'open',
      owner: true,
      members: [{ memberId: friendId, chatName: 'Leo', owner: true, you: true }],
    });
    expect((await list(friend, code)).data.map((message) => message.body)).toEqual(['see you']);
    expect(await view(host, hosted)).toMatchObject({
      owner: true,
      members: [{ chatName: 'Ava', owner: true, you: true }],
    });
    expect(await (await call('GET', `/v1/rooms/${alone}`)).json()).toMatchObject({
      data: { status: 'closed' },
    });
  });

  describe('Voice seats', () => {
    const callId: string = randomUUID();
    const voicePath = (code: string, id = callId) => `/v1/rooms/${code}/voice?callId=${id}`;
    const voice = (method: string, cookie: string | undefined, code: string, id?: string) =>
      call(method, voicePath(code, id), cookie);

    async function takeSeat(cookie: string, code: string, id?: string): Promise<VoiceSeat> {
      const response = await voice('POST', cookie, code, id);
      expect(response.status).toBe(200);
      expect(response.headers.get('cache-control')).toBe('private, no-store');
      return ((await response.json()) as { data: VoiceSeat }).data;
    }

    const memberId = async (cookie: string, code: string) =>
      (await view(cookie, code)).members.find((member) => member.you)?.memberId ?? '';

    const seatKey = async (code: string) =>
      `room:${(await prisma.room.findUniqueOrThrow({ where: { code } })).id}:voice`;

    it('gives a Member a 45-second seat with no ICE servers and the other seated Members as peers', async () => {
      const { owner, friend, code } = await roomWithFriend();
      const [ownerId, friendId] = [await memberId(owner, code), await memberId(friend, code)];

      expect(await takeSeat(owner, code)).toEqual({
        iceServers: [],
        iceTransportPolicy: 'all',
        peers: [],
        seatSeconds: 45,
      });
      expect((await takeSeat(friend, code)).peers).toEqual([ownerId]);
      expect((await takeSeat(owner, code)).peers).toEqual([friendId]);

      const seen = await view(friend, code);
      expect(seen.voiceEnabled).toBe(true);
      expect([...seen.voice].sort()).toEqual([ownerId, friendId].sort());
      const expiry = await redis.zscore(await seatKey(code), friendId);
      expect(Number(expiry) - Date.now()).toBeGreaterThan(40_000);
      expect(Number(expiry) - Date.now()).toBeLessThanOrEqual(45_000);
    });

    it('refuses a Guest, a non-member, a removed Member, and a Member of a closed room', async () => {
      const { owner, friend, code } = await roomWithFriend();
      const stranger = await signInNamed('Zed');

      const guest = await voice('POST', undefined, code);
      expect(guest.status).toBe(401);
      expect(await guest.json()).toMatchObject({ error: { code: 'NOT_SIGNED_IN' } });
      const outsider = await voice('POST', stranger, code);
      expect(outsider.status).toBe(403);
      expect(await outsider.json()).toMatchObject({ error: { code: 'NOT_ROOM_MEMBER' } });

      const friendId = await memberId(friend, code);
      expect((await call('DELETE', `/v1/rooms/${code}/members/${friendId}`, owner)).status).toBe(
        204,
      );
      const removed = await voice('POST', friend, code);
      expect(removed.status).toBe(403);
      expect(await removed.json()).toMatchObject({ error: { code: 'REMOVED_FROM_ROOM' } });
      expect((await view(stranger, code)).voice).toEqual([]);

      const lonely = await signInNamed('Ava');
      const closing = await makeRoom(lonely);
      const stayer = await signInNamed('Ivy');
      expect((await join(stayer, closing)).status).toBe(200);
      await prisma.room.update({ where: { code: closing }, data: { closedAt: new Date() } });
      const closed = await voice('POST', stayer, closing);
      expect(closed.status).toBe(410);
      expect(await closed.json()).toMatchObject({ error: { code: 'ROOM_CLOSED' } });
    });

    it('renews a seat with 204, and answers VOICE_SEAT_GONE once it has expired or was never taken', async () => {
      const { owner, friend, code } = await roomWithFriend();
      const ownerId = await memberId(owner, code);
      await takeSeat(owner, code);
      const key = await seatKey(code);
      await redis.zadd(key, Date.now() + 5_000, ownerId);

      const renewed = await voice('PUT', owner, code);
      expect(renewed.status).toBe(204);
      expect(Number(await redis.zscore(key, ownerId)) - Date.now()).toBeGreaterThan(40_000);

      await redis.zadd(key, Date.now() - 1, ownerId);
      for (const cookie of [owner, friend]) {
        const gone = await voice('PUT', cookie, code);
        expect(gone.status).toBe(409);
        expect(await gone.json()).toMatchObject({ error: { code: 'VOICE_SEAT_GONE' } });
      }
      expect((await view(friend, code)).voice).toEqual([]);
      expect((await takeSeat(friend, code)).peers).toEqual([]);
    });

    it('leaves with 204 every time, freeing the seat', async () => {
      const { owner, friend, code } = await roomWithFriend();
      await takeSeat(owner, code);
      await takeSeat(friend, code);

      for (let attempt = 0; attempt < 2; attempt += 1) {
        expect((await voice('DELETE', owner, code)).status).toBe(204);
      }

      expect((await view(friend, code)).voice).toEqual([await memberId(friend, code)]);
      expect((await takeSeat(friend, code)).peers).toEqual([]);
    });

    it('publishes voice-joined with the peers and voice-left on rooms:v1', async () => {
      const { owner, friend, code } = await roomWithFriend();
      const room = await prisma.room.findUniqueOrThrow({ where: { code } });
      const [ownerId, friendId] = [await memberId(owner, code), await memberId(friend, code)];

      const joined = await published(async () => {
        await takeSeat(owner, code);
        await takeSeat(friend, code);
      }, 2);
      expect(joined).toEqual([
        { v: 1, type: 'voice-joined', roomId: room.id, memberId: ownerId, peers: [] },
        { v: 1, type: 'voice-joined', roomId: room.id, memberId: friendId, peers: [ownerId] },
      ]);

      const left = await published(async () => {
        expect((await voice('DELETE', friend, code)).status).toBe(204);
        expect((await voice('DELETE', friend, code)).status).toBe(204);
        await takeSeat(owner, code);
      }, 2);
      expect(left).toEqual([
        { v: 1, type: 'voice-left', roomId: room.id, memberId: friendId },
        { v: 1, type: 'voice-joined', roomId: room.id, memberId: ownerId, peers: [] },
      ]);
    });

    it('logs voice-join and voice-leave with the Account and room IDs only', async () => {
      const { friend, code } = await roomWithFriend();
      const room = await prisma.room.findUniqueOrThrow({ where: { code } });

      const lines = await captureLogs(async () => {
        await takeSeat(friend, code);
        expect((await voice('DELETE', friend, code)).status).toBe(204);
      });

      const actions = lines.filter((line) => line.event === 'room-action');
      expect(actions.map((line) => line.action)).toEqual(['voice-join', 'voice-leave']);
      for (const line of actions) {
        const { level, pid, timestamp, context, requestId, ...fields } = line;
        expect({ level, context, requestId }).toEqual({
          level: 'log',
          context: 'Rooms',
          requestId: expect.any(String),
        });
        expect([pid, timestamp]).not.toContain(undefined);
        expect(fields).toEqual({
          event: 'room-action',
          action: expect.any(String),
          roomId: room.id,
          userId: expect.any(String),
        });
      }
      expect(JSON.stringify(lines)).not.toMatch(/Leo|Mia|192\.0\.2\./);
    });

    async function roomOfFive(): Promise<{ cookies: string[]; ids: string[]; code: string }> {
      const owner = await signInNamed('Mia');
      const code = await makeRoom(owner);
      const cookies = [owner];
      for (const name of ['Leo', 'Ava', 'Ivy', 'Zed']) {
        const cookie = await signInNamed(name);
        expect((await join(cookie, code)).status).toBe(200);
        cookies.push(cookie);
      }
      const ids = await Promise.all(cookies.map((cookie) => memberId(cookie, code)));
      return { cookies, ids, code };
    }

    it('answers VOICE_FULL to the 5th seat, lets the 4 seated take theirs again, and an expired seat frees a place', async () => {
      const { cookies, ids, code } = await roomOfFive();
      const [first, , , fourth, fifth] = cookies as [string, string, string, string, string];
      for (const cookie of cookies.slice(0, 4)) await takeSeat(cookie, code);

      const full = await voice('POST', fifth, code);
      expect(full.status).toBe(409);
      expect(await full.json()).toMatchObject({ error: { code: 'VOICE_FULL' } });
      expect((await takeSeat(fourth, code)).peers).toHaveLength(3);
      expect([...(await view(fifth, code)).voice].sort()).toEqual(ids.slice(0, 4).sort());

      await redis.zadd(await seatKey(code), Date.now() - 1, ids[0] ?? '');
      expect([...(await takeSeat(fifth, code)).peers].sort()).toEqual(ids.slice(1, 4).sort());
      const late = await voice('POST', first, code);
      expect(late.status).toBe(409);
      expect(await late.json()).toMatchObject({ error: { code: 'VOICE_FULL' } });
    });

    it('answers RATE_LIMITED to the 21st seat join from one Account in an hour, not counting renewals', async () => {
      const { friend, code } = await roomWithFriend();
      for (let attempt = 1; attempt <= 20; attempt += 1) {
        await takeSeat(friend, code);
        expect((await voice('PUT', friend, code)).status).toBe(204);
        expect((await voice('DELETE', friend, code)).status).toBe(204);
      }

      const twentyFirst = await voice('POST', friend, code);

      expect(twentyFirst.status).toBe(429);
      expect(await twentyFirst.json()).toMatchObject({ error: { code: 'RATE_LIMITED' } });
      expect((await view(friend, code)).voice).toEqual([]);
    });

    it('lets a seated Member take their seat again after every reconnect without using up the limit', async () => {
      const { friend, code } = await roomWithFriend();
      for (let reconnect = 1; reconnect <= 25; reconnect += 1) await takeSeat(friend, code);

      expect((await voice('DELETE', friend, code)).status).toBe(204);
      await takeSeat(friend, code);
    });

    it('ends the seat and publishes voice-left when a seated Member leaves, is removed or closes the room as the last one out', async () => {
      const { cookies, ids, code } = await roomOfFive();
      const [owner, leaver, removed] = cookies as [string, string, string];
      const [ownerId, leaverId, removedId] = ids as [string, string, string];
      const room = await prisma.room.findUniqueOrThrow({ where: { code } });
      for (const cookie of [owner, leaver, removed]) await takeSeat(cookie, code);

      const events = await published(async () => {
        expect((await leave(leaver, code)).status).toBe(204);
        expect((await remove(owner, code, removedId)).status).toBe(204);
      }, 4);

      expect(events).toEqual([
        { v: 1, type: 'voice-left', roomId: room.id, memberId: leaverId },
        { v: 1, type: 'member-left', roomId: room.id, memberId: leaverId },
        { v: 1, type: 'voice-left', roomId: room.id, memberId: removedId },
        { v: 1, type: 'member-removed', roomId: room.id, memberId: removedId },
      ]);
      expect(await view(owner, code)).toMatchObject({ voice: [ownerId] });

      const lonely = await signInNamed('Ada');
      const alone = await makeRoom(lonely);
      const aloneRoom = await prisma.room.findUniqueOrThrow({ where: { code: alone } });
      const lonelyId = await memberId(lonely, alone);
      await takeSeat(lonely, alone);
      const closing = await published(async () => {
        expect((await leave(lonely, alone)).status).toBe(204);
      }, 3);
      expect(closing).toEqual([
        { v: 1, type: 'voice-left', roomId: aloneRoom.id, memberId: lonelyId },
        { v: 1, type: 'member-left', roomId: aloneRoom.id, memberId: lonelyId },
        { v: 1, type: 'room-closed', roomId: aloneRoom.id },
      ]);
      expect(await redis.exists(await seatKey(alone))).toBe(0);
    });

    it('moves Voice to the newest tab: the first tab is told, and can neither free, renew nor keep the one seat', async () => {
      const { owner, friend, code } = await roomWithFriend();
      const room = await prisma.room.findUniqueOrThrow({ where: { code } });
      const [ownerId, friendId] = [await memberId(owner, code), await memberId(friend, code)];
      const [firstTab, secondTab] = [randomUUID(), randomUUID()];
      await takeSeat(friend, code);
      await takeSeat(owner, code, firstTab);

      const events = await published(async () => {
        await takeSeat(owner, code, firstTab);
        await takeSeat(owner, code, secondTab);
        expect((await voice('DELETE', owner, code, firstTab)).status).toBe(204);
        const stale = await voice('PUT', owner, code, firstTab);
        expect(stale.status).toBe(409);
        expect(await stale.json()).toMatchObject({ error: { code: 'VOICE_MOVED' } });
        expect((await voice('PUT', owner, code, secondTab)).status).toBe(204);
        expect((await voice('DELETE', owner, code, secondTab)).status).toBe(204);
      }, 4);

      const joined = {
        v: 1,
        type: 'voice-joined',
        roomId: room.id,
        memberId: ownerId,
        peers: [friendId],
      };
      expect(events).toEqual([
        joined,
        { v: 1, type: 'voice-moved', roomId: room.id, memberId: ownerId, callId: firstTab },
        joined,
        { v: 1, type: 'voice-left', roomId: room.id, memberId: ownerId },
      ]);
    });

    it('holds one seat per Account while a second tab joins the same room', async () => {
      const { owner, code } = await roomWithFriend();
      const ownerId = await memberId(owner, code);
      await takeSeat(owner, code, randomUUID());
      await takeSeat(owner, code, randomUUID());

      expect((await view(owner, code)).voice).toEqual([ownerId]);
      expect(await redis.zcard(await seatKey(code))).toBe(1);
    });

    it('frees the seat in the first room when the Account joins Voice in another room', async () => {
      const { owner, friend, code } = await roomWithFriend();
      const hosted = await makeRoom(friend);
      const [first, second] = await Promise.all(
        [code, hosted].map((roomCode) =>
          prisma.room.findUniqueOrThrow({ where: { code: roomCode } }),
        ),
      );
      const friendId = await memberId(friend, code);
      const [firstTab, secondTab] = [randomUUID(), randomUUID()];
      await takeSeat(friend, code, firstTab);

      const events = await published(() => takeSeat(friend, hosted, secondTab).then(() => {}), 3);

      expect(events).toEqual([
        { v: 1, type: 'voice-moved', roomId: first?.id, memberId: friendId, callId: firstTab },
        { v: 1, type: 'voice-left', roomId: first?.id, memberId: friendId },
        { v: 1, type: 'voice-joined', roomId: second?.id, memberId: friendId, peers: [] },
      ]);
      expect((await view(owner, code)).voice).toEqual([]);
      expect((await view(friend, hosted)).voice).toEqual([friendId]);
    });

    it('refuses a Voice call without a call ID', async () => {
      const { owner, code } = await roomWithFriend();
      const response = await call('POST', `/v1/rooms/${code}/voice`, owner);

      expect(response.status).toBe(400);
      expect(await response.json()).toMatchObject({ error: { code: 'VALIDATION_FAILED' } });
    });

    it('ends the seat of a deleted Account and publishes voice-left once, in the room it sat in', async () => {
      const { owner, friend, code } = await roomWithFriend();
      const other = await signInNamed('Ava');
      const hosted = await makeRoom(other);
      expect((await join(friend, hosted)).status).toBe(200);
      const friendId = await memberId(friend, code);
      const second = await prisma.room.findUnique({ where: { code: hosted } });
      await takeSeat(owner, code);
      await takeSeat(friend, code);
      await takeSeat(friend, hosted);

      const events = await published(async () => {
        expect((await call('DELETE', '/v1/me', friend)).status).toBe(204);
      }, 4);

      expect(events.filter(({ type }) => type === 'voice-left')).toEqual([
        { v: 1, type: 'voice-left', roomId: second?.id, memberId: friendId },
      ]);
      expect(await view(owner, code)).toMatchObject({ voice: [await memberId(owner, code)] });
      expect(await redis.zscore(await seatKey(hosted), friendId)).toBeNull();
    });

    it('answers VOICE_OFF on every Voice route and voiceEnabled false while ROOM_VOICE is off', async () => {
      const { owner, code } = await roomWithFriend();
      let off: INestApplication | undefined;
      try {
        off = await createApp(
          testEnv(api.postgres.getConnectionUri(), api.redis.getConnectionUrl(), {
            FRIEND_ROOMS: 'on',
            RESEND_BASE_URL: resend.url,
            RESEND_API_KEY: 're_test_fake',
            RESEND_FROM: 'playnest <sign-in@example.com>',
          }),
        );
        await off.listen(0);
        const baseUrl = await off.getUrl();
        for (const method of ['POST', 'PUT', 'DELETE']) {
          const response = await call(method, voicePath(code), owner, undefined, baseUrl);

          expect(response.status).toBe(404);
          expect(await response.json()).toMatchObject({ error: { code: 'VOICE_OFF' } });
        }
        const seen = await call('GET', `/v1/rooms/${code}/me`, owner, undefined, baseUrl);
        expect(((await seen.json()) as { data: RoomView }).data).toMatchObject({
          voiceEnabled: false,
          voice: [],
        });
      } finally {
        await off?.close();
      }
    });

    it('hands out the TURN URLs with a fresh 10-minute shared-secret credential and the ICE policy', async () => {
      const { owner, code } = await roomWithFriend();
      const ownerId = await memberId(owner, code);
      const secret = randomBytes(24).toString('hex');
      let turn: INestApplication | undefined;
      try {
        turn = await createApp(
          testEnv(api.postgres.getConnectionUri(), api.redis.getConnectionUrl(), {
            FRIEND_ROOMS: 'on',
            ROOM_VOICE: 'on',
            RESEND_BASE_URL: resend.url,
            RESEND_API_KEY: 're_test_fake',
            RESEND_FROM: 'playnest <sign-in@example.com>',
            VOICE_STUN_URLS: 'stun:stun.test:3478',
            VOICE_TURN_PROVIDER: 'shared-secret',
            VOICE_TURN_URLS: 'turn:turn.test:3478,turns:turn.test:5349',
            VOICE_TURN_SHARED_SECRET: secret,
            VOICE_ICE_POLICY: 'relay',
          }),
        );
        await turn.listen(0);
        const response = await call('POST', voicePath(code), owner, undefined, await turn.getUrl());

        expect(response.status).toBe(200);
        const seat = ((await response.json()) as { data: VoiceSeat }).data;
        expect(seat.iceTransportPolicy).toBe('relay');
        const [stun, relay] = seat.iceServers as {
          urls: string[];
          username?: string;
          credential?: string;
        }[];
        expect(stun).toEqual({ urls: ['stun:stun.test:3478'] });
        expect(relay?.urls).toEqual(['turn:turn.test:3478', 'turns:turn.test:5349']);
        const username = relay?.username ?? '';
        expect(username).toMatch(/^\d+:[0-9a-f]{16}$/);
        expect(username).not.toContain(ownerId);
        expect(relay?.credential).toBe(
          createHmac('sha1', secret).update(username).digest('base64'),
        );
        const expiresIn = Number(username.split(':')[0]) * 1000 - Date.now();
        expect(expiresIn).toBeGreaterThan(9 * 60 * 1000);
        expect(expiresIn).toBeLessThanOrEqual(10 * 60 * 1000);
        expect(JSON.stringify(seat)).not.toContain(secret);
      } finally {
        await turn?.close();
      }
    });

    it('hands out a Cloudflare TURN credential per seat and falls back to STUN only, logging no token, when Cloudflare fails', async () => {
      const { owner, friend, code } = await roomWithFriend();
      const cloudflare = await startFakeCloudflareTurn({ apiToken: 'cf-test-api-token' });
      let turn: INestApplication | undefined;
      try {
        turn = await createApp(
          testEnv(api.postgres.getConnectionUri(), api.redis.getConnectionUrl(), {
            FRIEND_ROOMS: 'on',
            ROOM_VOICE: 'on',
            RESEND_BASE_URL: resend.url,
            RESEND_API_KEY: 're_test_fake',
            RESEND_FROM: 'playnest <sign-in@example.com>',
            VOICE_STUN_URLS: 'stun:stun.cloudflare.com:3478',
            VOICE_TURN_PROVIDER: 'cloudflare',
            VOICE_TURN_KEY_ID: cloudflare.keyId,
            VOICE_TURN_API_TOKEN: cloudflare.apiToken,
            VOICE_TURN_API_URL: cloudflare.url,
          }),
        );
        await turn.listen(0);
        const baseUrl = await turn.getUrl();
        const takeSeat = async (cookie: string) => {
          const response = await call('POST', voicePath(code), cookie, undefined, baseUrl);
          expect(response.status).toBe(200);
          return ((await response.json()) as { data: VoiceSeat }).data;
        };

        const seat = await takeSeat(owner);
        let fallback: VoiceSeat | undefined;
        const lines = await captureLogs(async () => {
          cloudflare.failNext(503);
          fallback = await takeSeat(friend);
        });

        expect(cloudflare.requests.map((request) => request.body)).toEqual([
          { ttl: 600 },
          { ttl: 600 },
        ]);
        expect(seat.iceTransportPolicy).toBe('all');
        expect(seat.iceServers).toEqual([
          { urls: ['stun:stun.cloudflare.com:3478'] },
          {
            urls: expect.arrayContaining([
              'turn:turn.cloudflare.com:3478?transport=udp',
            ]) as unknown,
            username: 'fake-username-1',
            credential: 'fake-credential-1',
          },
        ]);
        expect(fallback?.iceServers).toEqual([{ urls: ['stun:stun.cloudflare.com:3478'] }]);
        expect(lines.filter((line) => line.event === 'turn-credentials-failed')).toEqual([
          expect.objectContaining({
            level: 'warn',
            context: 'Voice',
            provider: 'cloudflare',
            reason: 'status-503',
            requestId: expect.any(String) as unknown,
          }),
        ]);
        const logged = JSON.stringify(lines);
        expect(logged).not.toContain(cloudflare.apiToken);
        expect(logged).not.toContain('fake-credential');
        expect(JSON.stringify([seat, fallback])).not.toContain(cloudflare.apiToken);
      } finally {
        await turn?.close();
        await cloudflare.stop();
      }
    });
  });

  it('answers 404 NOT_FOUND on every room route while FRIEND_ROOMS is off', async () => {
    const code = await makeRoom(await signIn());
    const cookie = await signIn();
    let off: INestApplication | undefined;
    try {
      off = await createApp(
        testEnv(api.postgres.getConnectionUri(), api.redis.getConnectionUrl(), {
          RESEND_BASE_URL: resend.url,
          RESEND_API_KEY: 're_test_fake',
          RESEND_FROM: 'playnest <sign-in@example.com>',
        }),
      );
      await off.listen(0);
      const baseUrl = await off.getUrl();
      for (const [method, path, body] of [
        ['POST', '/v1/rooms', { gameSlug: 'golf-orbit' }],
        ['GET', `/v1/rooms/${code}`, undefined],
        ['GET', `/v1/rooms/${code}/me`, undefined],
        ['POST', `/v1/rooms/${code}/members`, undefined],
        ['GET', `/v1/rooms/${code}/messages`, undefined],
        ['POST', `/v1/rooms/${code}/messages`, { body: 'hello' }],
        ['POST', `/v1/rooms/${code}/ticket`, undefined],
        ['DELETE', `/v1/rooms/${code}/members/me`, undefined],
        ['DELETE', `/v1/rooms/${code}/members/${randomUUID()}`, undefined],
        ['POST', `/v1/rooms/${code}/reports`, { memberId: randomUUID(), reason: 'spam' }],
        ['POST', `/v1/rooms/${code}/invites`, { friendId: randomUUID() }],
        ['GET', '/v1/me/room-invites', undefined],
        ['DELETE', `/v1/me/room-invites/${code}`, undefined],
        ['PUT', '/v1/me/chat-name', { chatName: 'Mia' }],
        ['POST', `/v1/rooms/${code}/voice?callId=${randomUUID()}`, undefined],
        ['GET', '/v1/me/blocks', undefined],
        ['PUT', `/v1/me/blocks/${randomUUID()}`, undefined],
        ['DELETE', `/v1/me/blocks/${randomUUID()}`, undefined],
      ] as const) {
        const response = await call(method, path, cookie, body, baseUrl);

        expect(response.status).toBe(404);
        expect(await response.json()).toMatchObject({ error: { code: 'NOT_FOUND' } });
      }
    } finally {
      await off?.close();
    }
  });
});
