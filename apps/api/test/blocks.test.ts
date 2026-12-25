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

interface Envelope<T> {
  data: T;
}

interface Account {
  cookie: string;
  memberId: string;
}

interface Member {
  memberId: string;
  chatName: string;
  blocked: boolean;
}

interface ChatMessage {
  id: string;
  memberId: string;
  body: string;
}

describe('Blocking a member over HTTP', () => {
  let api: StartedApi;
  let prisma: PrismaClient;
  let resend: FakeResend;
  let nextIp = 1;
  let nextEmail = 1;

  function call(method: string, path: string, cookie?: string, body?: unknown) {
    return fetch(`${api.baseUrl}${path}`, {
      method,
      headers: {
        'x-forwarded-for': `192.0.2.${nextIp++ % 250}`,
        origin: webOrigin,
        ...(body === undefined ? {} : { 'content-type': 'application/json' }),
        ...(cookie ? { cookie } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  }

  const errorCode = async (response: Response) =>
    ((await response.json()) as { error: { code: string } }).error.code;

  async function signIn(chatName: string): Promise<Account> {
    const email = `blocker${nextEmail++}@example.com`;
    const cookie = await signInByEmail(call, resend, email);
    expect((await call('PUT', '/v1/me/chat-name', cookie, { chatName })).status).toBe(204);
    const { id } = await prisma.user.findUniqueOrThrow({ where: { email } });
    return { cookie, memberId: id };
  }

  async function roomOf(...names: string[]): Promise<{ code: string; members: Account[] }> {
    const members = await Promise.all(names.map((name) => signIn(name)));
    const [owner, ...others] = members;
    if (!owner) throw new Error('a room needs an owner');
    const created = await call('POST', '/v1/rooms', owner.cookie, { gameSlug: 'golf-orbit' });
    expect(created.status).toBe(201);
    const { code } = ((await created.json()) as Envelope<{ code: string }>).data;
    for (const member of others) {
      expect((await call('POST', `/v1/rooms/${code}/members`, member.cookie)).status).toBe(200);
    }
    return { code, members };
  }

  const block = (account: Account, memberId: string) =>
    call('PUT', `/v1/me/blocks/${memberId}`, account.cookie);

  const unblock = (account: Account, memberId: string) =>
    call('DELETE', `/v1/me/blocks/${memberId}`, account.cookie);

  async function blocks(account: Account): Promise<{ memberId: string; chatName: string }[]> {
    const response = await call('GET', '/v1/me/blocks', account.cookie);
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('private, no-store');
    return ((await response.json()) as Envelope<{ memberId: string; chatName: string }[]>).data;
  }

  async function send(account: Account, code: string, body: string): Promise<ChatMessage> {
    const response = await call('POST', `/v1/rooms/${code}/messages`, account.cookie, { body });
    expect(response.status).toBe(201);
    return ((await response.json()) as Envelope<ChatMessage>).data;
  }

  async function history(account: Account, code: string): Promise<string[]> {
    const response = await call('GET', `/v1/rooms/${code}/messages`, account.cookie);
    expect(response.status).toBe(200);
    return ((await response.json()) as Envelope<ChatMessage[]>).data.map(({ body }) => body);
  }

  async function view(account: Account, code: string): Promise<{ members: Member[] }> {
    const response = await call('GET', `/v1/rooms/${code}/me`, account.cookie);
    expect(response.status).toBe(200);
    return ((await response.json()) as Envelope<{ members: Member[] }>).data;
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
        ROOM_VOICE: 'on',
        RESEND_BASE_URL: resend.url,
        RESEND_API_KEY: 're_test_fake',
        RESEND_FROM: 'playnest <sign-in@example.com>',
      },
    });
    const databaseUrl = api.postgres.getConnectionUri();
    applyMigrations(databaseUrl);
    prisma = createPrismaClient(databaseUrl);
    await syncFeed(
      prisma,
      PLAYGAMA,
      playgamaAdapter(async () => playgamaSample),
    );
  });

  afterAll(async () => {
    await prisma?.$disconnect();
    await api?.stop();
    await resend?.stop();
  });

  it('blocks and unblocks idempotently, and lists blocks newest first with chat names', async () => {
    const { members } = await roomOf('Mia', 'Leo', 'Ada');
    const [mia, leo, ada] = members as [Account, Account, Account];

    for (const target of [leo, leo, ada]) {
      const response = await block(mia, target.memberId);
      expect(response.status).toBe(204);
      expect(response.headers.get('cache-control')).toBe('private, no-store');
    }
    expect(await blocks(mia)).toEqual([
      { memberId: ada.memberId, chatName: 'Ada' },
      { memberId: leo.memberId, chatName: 'Leo' },
    ]);
    expect(await blocks(leo)).toEqual([]);

    expect((await unblock(mia, leo.memberId)).status).toBe(204);
    expect((await unblock(mia, leo.memberId)).status).toBe(204);
    expect(await blocks(mia)).toEqual([{ memberId: ada.memberId, chatName: 'Ada' }]);
  });

  it('refuses an Account never in a room with me, an unknown id, myself and a Guest', async () => {
    const { members } = await roomOf('Mia', 'Leo');
    const [mia] = members as [Account, Account];
    const stranger = await signIn('Zed');

    for (const memberId of [stranger.memberId, randomUUID()]) {
      const response = await block(mia, memberId);
      expect(response.status).toBe(404);
      expect(await errorCode(response)).toBe('REPORT_TARGET_NOT_FOUND');
    }
    const self = await block(mia, mia.memberId);
    expect(self.status).toBe(400);
    expect(await errorCode(self)).toBe('VALIDATION_FAILED');
    expect((await block(mia, 'not-a-uuid')).status).toBe(400);
    expect((await call('PUT', `/v1/me/blocks/${stranger.memberId}`)).status).toBe(401);
    expect((await call('GET', '/v1/me/blocks')).status).toBe(401);
    expect(await prisma.userBlock.count({ where: { userId: mia.memberId } })).toBe(0);
  });

  it('refuses the 501st block with BLOCK_LIMIT_REACHED and still accepts repeating a block', async () => {
    const { members } = await roomOf('Mia', 'Leo', 'Ada');
    const [mia, leo, ada] = members as [Account, Account, Account];
    const others = await Promise.all(
      Array.from({ length: 499 }, (_, n) =>
        prisma.user.create({
          data: { email: `limit${nextEmail}-${n}@example.com`, adultConfirmedAt: new Date() },
          select: { id: true },
        }),
      ),
    );
    await prisma.userBlock.createMany({
      data: others.map(({ id }) => ({ userId: mia.memberId, blockedUserId: id })),
    });
    expect((await block(mia, leo.memberId)).status).toBe(204);

    const refused = await block(mia, ada.memberId);

    expect(refused.status).toBe(409);
    expect(await errorCode(refused)).toBe('BLOCK_LIMIT_REACHED');
    expect((await block(mia, leo.memberId)).status).toBe(204);
    expect(await prisma.userBlock.count({ where: { userId: mia.memberId } })).toBe(500);
  });

  it('allows 30 blocks an hour, then RATE_LIMITED', async () => {
    const { members } = await roomOf('Mia', 'Leo');
    const [mia, leo] = members as [Account, Account];

    for (let n = 0; n < 30; n += 1) expect((await block(mia, leo.memberId)).status).toBe(204);
    const limited = await block(mia, leo.memberId);

    expect(limited.status).toBe(429);
    expect(await errorCode(limited)).toBe('RATE_LIMITED');
  });

  it('leaves messages out of the history both ways and keeps them for a third member', async () => {
    const { code, members } = await roomOf('Mia', 'Leo', 'Ada');
    const [mia, leo, ada] = members as [Account, Account, Account];
    await send(mia, code, 'from mia');
    await send(leo, code, 'from leo');
    await send(ada, code, 'from ada');

    expect((await block(mia, leo.memberId)).status).toBe(204);

    expect(await history(mia, code)).toEqual(['from ada', 'from mia']);
    expect(await history(leo, code)).toEqual(['from ada', 'from leo']);
    expect(await history(ada, code)).toEqual(['from ada', 'from leo', 'from mia']);

    expect((await unblock(mia, leo.memberId)).status).toBe(204);
    expect(await history(mia, code)).toEqual(['from ada', 'from leo', 'from mia']);
  });

  it('publishes each message with hiddenFrom: the Accounts in the room with a block either way with the sender', async () => {
    const { code, members } = await roomOf('Mia', 'Leo', 'Ada');
    const [mia, leo, ada] = members as [Account, Account, Account];
    const outsider = (await roomOf('Zed')).members[0] as Account;
    expect((await block(mia, leo.memberId)).status).toBe(204);
    await prisma.userBlock.create({
      data: { userId: leo.memberId, blockedUserId: outsider.memberId },
    });

    const hiddenFrom = async (sender: Account) => {
      const events = await published(async () => {
        await send(sender, code, 'hello there');
      });
      return events.map((event) => event.hiddenFrom);
    };

    expect(await hiddenFrom(leo)).toEqual([[mia.memberId]]);
    expect(await hiddenFrom(mia)).toEqual([[leo.memberId]]);
    expect(await hiddenFrom(ada)).toEqual([[]]);
  });

  const callId = randomUUID();
  const voicePath = (code: string) => `/v1/rooms/${code}/voice?callId=${callId}`;

  async function joinVoice(account: Account, code: string): Promise<string[]> {
    const response = await call('POST', voicePath(code), account.cookie);
    expect(response.status).toBe(200);
    return ((await response.json()) as Envelope<{ peers: string[] }>).data.peers.sort();
  }

  const ids = (...accounts: Account[]) => accounts.map(({ memberId }) => memberId).sort();

  it("leaves a blocked pair out of each other's Voice peers either way, while a third member's peers hold both", async () => {
    const { code, members } = await roomOf('Mia', 'Leo', 'Ada');
    const [mia, leo, ada] = members as [Account, Account, Account];
    const room = await prisma.room.findUniqueOrThrow({ where: { code } });
    expect((await block(leo, mia.memberId)).status).toBe(204);

    expect(await joinVoice(mia, code)).toEqual([]);
    const events = await published(async () => {
      expect(await joinVoice(leo, code)).toEqual([]);
      expect(await joinVoice(ada, code)).toEqual(ids(mia, leo));
      expect(await joinVoice(mia, code)).toEqual(ids(ada));
    }, 3);

    expect(events.map((event) => ({ ...event, peers: (event.peers as string[]).sort() }))).toEqual([
      { v: 1, type: 'voice-joined', roomId: room.id, memberId: leo.memberId, peers: [] },
      { v: 1, type: 'voice-joined', roomId: room.id, memberId: ada.memberId, peers: ids(mia, leo) },
      { v: 1, type: 'voice-joined', roomId: room.id, memberId: mia.memberId, peers: ids(ada) },
    ]);
  });

  it('publishes voice-peers-changed for both when a seated pair blocks or unblocks, and nothing when either is not seated or nothing changed', async () => {
    const { code, members } = await roomOf('Mia', 'Leo', 'Ada');
    const [mia, leo, ada] = members as [Account, Account, Account];
    const room = await prisma.room.findUniqueOrThrow({ where: { code } });
    const elsewhere = await roomOf('Zed');
    expect((await call('POST', `/v1/rooms/${elsewhere.code}/members`, mia.cookie)).status).toBe(
      200,
    );
    for (const account of [mia, leo, ada]) await joinVoice(account, code);
    for (const account of elsewhere.members) await joinVoice(account, elsewhere.code);
    const changes = (events: Record<string, unknown>[]) =>
      events
        .filter(({ type }) => type === 'voice-peers-changed')
        .map((event) => ({ ...event, peers: (event.peers as string[]).sort() }));

    const blocked = await published(() => block(mia, leo.memberId).then(() => undefined), 2);
    expect(changes(blocked)).toEqual([
      {
        v: 1,
        type: 'voice-peers-changed',
        roomId: room.id,
        memberId: mia.memberId,
        peers: ids(ada),
      },
      {
        v: 1,
        type: 'voice-peers-changed',
        roomId: room.id,
        memberId: leo.memberId,
        peers: ids(ada),
      },
    ]);

    const unblocked = await published(() => unblock(mia, leo.memberId).then(() => undefined), 2);
    expect(changes(unblocked)).toEqual([
      {
        v: 1,
        type: 'voice-peers-changed',
        roomId: room.id,
        memberId: mia.memberId,
        peers: ids(leo, ada),
      },
      {
        v: 1,
        type: 'voice-peers-changed',
        roomId: room.id,
        memberId: leo.memberId,
        peers: ids(mia, ada),
      },
    ]);

    expect((await call('DELETE', voicePath(code), leo.cookie)).status).toBe(204);
    const quiet = await published(async () => {
      await unblock(mia, leo.memberId);
      await block(mia, leo.memberId);
      await block(mia, leo.memberId);
      await unblock(ada, leo.memberId);
      expect((await call('DELETE', voicePath(code), ada.cookie)).status).toBe(204);
    });
    expect(quiet).toEqual([{ v: 1, type: 'voice-left', roomId: room.id, memberId: ada.memberId }]);
  });

  it("marks members I blocked in my room view, and leaves the blocked Account's view unchanged", async () => {
    const { code, members } = await roomOf('Mia', 'Leo', 'Ada');
    const [mia, leo] = members as [Account, Account, Account];
    const leoBefore = await view(leo, code);

    expect((await block(mia, leo.memberId)).status).toBe(204);

    expect(await view(leo, code)).toEqual(leoBefore);
    expect(
      (await view(mia, code)).members.map(({ chatName, blocked }) => ({ chatName, blocked })),
    ).toEqual([
      { chatName: 'Mia', blocked: false },
      { chatName: 'Leo', blocked: true },
      { chatName: 'Ada', blocked: false },
    ]);
  });

  it('logs block and unblock with the Account and the action only, never the blocked Account or a list', async () => {
    const { members } = await roomOf('Mia', 'Leo');
    const [mia, leo] = members as [Account, Account];

    const lines = await captureLogs(async () => {
      await block(mia, leo.memberId);
      await blocks(mia);
      await unblock(mia, leo.memberId);
    });

    const actions = lines.filter((line) => line.event === 'room-action');
    expect(actions.map(({ userId, action }) => ({ userId, action }))).toEqual([
      { userId: mia.memberId, action: 'block' },
      { userId: mia.memberId, action: 'unblock' },
    ]);
    for (const line of actions) {
      expect(Object.keys(line).sort()).toEqual(
        expect.arrayContaining(['action', 'event', 'requestId', 'userId']),
      );
      expect(line).not.toHaveProperty('roomId');
    }
    expect(JSON.stringify(lines)).not.toContain(leo.memberId);
    expect(JSON.stringify(lines)).not.toContain('Leo');
  });
});
