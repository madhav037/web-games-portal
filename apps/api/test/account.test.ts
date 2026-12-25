import { applyMigrations, createPrismaClient, type PrismaClient } from '@wgp/db';
import { syncFeed } from '@wgp/worker/feed-sync';
import { PLAYGAMA, playgamaAdapter } from '@wgp/worker/playgama-source';
import playgamaSample from '@wgp/worker/playgama-sample' with { type: 'json' };
import { Redis } from 'ioredis';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { type FakeResend, startFakeResend } from '../../../infra/ci/fake-resend.mjs';
import { type StartedApi, startApi, webOrigin } from './start-api.js';

describe('Signing out everywhere and deleting the Account over HTTP', () => {
  let api: StartedApi;
  let prisma: PrismaClient;
  let resend: FakeResend;
  let nextIp = 1;
  let nextEmail = 1;

  const freshIp = () => `203.0.113.${nextIp++}`;
  const freshEmail = () => `account${nextEmail++}@example.com`;

  function call(method: string, path: string, cookie?: string, body?: unknown) {
    return fetch(`${api.baseUrl}${path}`, {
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

  async function signIn(email: string): Promise<string> {
    expect(
      (await call('POST', '/v1/auth/email-link', undefined, { email, ageConfirmed: true })).status,
    ).toBe(202);
    const link = resend.emails
      .filter((mail) => mail.to.includes(email))
      .at(-1)
      ?.text.match(/https?:\S+/)?.[0];
    const token = new URL(link ?? webOrigin).searchParams.get('token');
    const confirmed = await call('POST', '/v1/auth/email-link/confirm', undefined, { token });
    expect(confirmed.status).toBe(204);
    return confirmed.headers.getSetCookie()[0]?.split(';')[0] ?? '';
  }

  const me = (cookie: string) => call('GET', '/v1/me', cookie);

  async function createChallenge(cookie?: string): Promise<string> {
    const response = await call('POST', '/v1/challenges', cookie, {
      gameSlug: 'golf-orbit',
      messageKey: 'play-with-me',
    });
    expect(response.status).toBe(201);
    return ((await response.json()) as { data: { code: string } }).data.code;
  }

  const userOf = (email: string) => prisma.user.findUniqueOrThrow({ where: { email } });

  beforeAll(async () => {
    resend = await startFakeResend();
    api = await startApi([], {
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

  it('signs every session of the Account out at once, despite the Redis cache', async () => {
    const email = freshEmail();
    const laptop = await signIn(email);
    const phone = await signIn(email);
    const someoneElse = await signIn(freshEmail());
    for (const cookie of [laptop, phone, someoneElse]) expect((await me(cookie)).status).toBe(200);

    const response = await call('POST', '/v1/auth/sign-out-everywhere', phone);

    expect(response.status).toBe(204);
    expect(response.headers.get('cache-control')).toBe('private, no-store');
    expect(response.headers.getSetCookie()[0]).toMatch(/^__Host-session=; .*Max-Age=0/);
    expect((await me(laptop)).status).toBe(401);
    expect((await me(phone)).status).toBe(401);
    expect((await me(someoneElse)).status).toBe(200);
    expect(await prisma.session.count({ where: { user: { email } } })).toBe(0);
  });

  it('keeps a session signed out everywhere while a request on it was still loading', async () => {
    const email = freshEmail();
    const laptop = await signIn(email);
    const phone = await signIn(email);
    expect((await me(phone)).status).toBe(200);
    let release = () => {};
    const released = new Promise<void>((resolve) => (release = resolve));
    let locked = () => {};
    const usersLocked = new Promise<void>((resolve) => (locked = resolve));
    const lock = prisma.$transaction(
      async (db) => {
        await db.$executeRaw`LOCK TABLE users IN ACCESS EXCLUSIVE MODE`;
        locked();
        await released;
      },
      { timeout: 60_000 },
    );
    await usersLocked;
    const loading = me(laptop);
    await expect
      .poll(
        async () =>
          (
            await prisma.$queryRaw<{ waiting: bigint }[]>`
              SELECT count(*) AS waiting FROM pg_stat_activity WHERE wait_event_type = 'Lock'`
          )[0]?.waiting,
      )
      .toBe(1n);

    expect((await call('POST', '/v1/auth/sign-out-everywhere', phone)).status).toBe(204);
    release();
    await lock;
    await loading;

    expect((await me(laptop)).status).toBe(401);
  });

  it('tells realtime to end the live connections of the Account when it signs out everywhere', async () => {
    const email = freshEmail();
    const cookie = await signIn(email);
    const { id } = await userOf(email);
    const subscriber = new Redis(api.redis.getConnectionUrl());
    const events: unknown[] = [];
    try {
      subscriber.on('message', (_channel: string, raw: string) => events.push(JSON.parse(raw)));
      await subscriber.subscribe('users:v1');
      expect((await call('POST', '/v1/auth/sign-out-everywhere', cookie)).status).toBe(204);
      await expect.poll(() => events).toEqual([{ v: 1, type: 'account-closed', to: [id] }]);
    } finally {
      subscriber.disconnect();
    }
  });

  it('answers NOT_SIGNED_IN to sign out everywhere and to deletion without a session', async () => {
    for (const [method, path] of [
      ['POST', '/v1/auth/sign-out-everywhere'],
      ['DELETE', '/v1/me'],
    ] as const) {
      const response = await call(method, path);
      expect(response.status).toBe(401);
      expect(((await response.json()) as { error: { code: string } }).error.code).toBe(
        'NOT_SIGNED_IN',
      );
    }
  });

  it('answers ACCOUNT_CHANGED and deletes nothing when the page showed another Account', async () => {
    const [shown, later] = [freshEmail(), freshEmail()];
    const shownCookie = await signIn(shown);
    const laterCookie = await signIn(later);
    const accountId = ((await (await me(shownCookie)).json()) as { data: { id: string } }).data.id;
    expect(accountId).toBe((await userOf(shown)).id);

    const refused = await call('DELETE', `/v1/me?accountId=${accountId}`, laterCookie);

    expect(refused.status).toBe(409);
    expect(((await refused.json()) as { error: { code: string } }).error.code).toBe(
      'ACCOUNT_CHANGED',
    );
    expect((await me(laterCookie)).status).toBe(200);
    expect((await userOf(later)).deletedAt).toBeNull();
    expect((await call('DELETE', '/v1/me?accountId=someone', laterCookie)).status).toBe(400);
    expect((await call('DELETE', `/v1/me?accountId=${accountId}`, shownCookie)).status).toBe(204);
  });

  it('records the creator of a Challenge link made while signed in, and none for a Guest', async () => {
    const email = freshEmail();
    const cookie = await signIn(email);

    const mine = await createChallenge(cookie);
    const guests = await createChallenge();

    const { id } = await userOf(email);
    expect(
      (await prisma.challenge.findUniqueOrThrow({ where: { code: mine } })).creatorUserId,
    ).toBe(id);
    expect(
      (await prisma.challenge.findUniqueOrThrow({ where: { code: guests } })).creatorUserId,
    ).toBeNull();
  });

  it('erases the personal rows, keeps a tombstone, ends every session and keeps Challenge links working', async () => {
    const email = freshEmail();
    const laptop = await signIn(email);
    const phone = await signIn(email);
    expect((await call('PUT', '/v1/library/favorites/golf-orbit', laptop)).status).toBe(204);
    expect((await call('PUT', '/v1/library/history/golf-orbit', laptop)).status).toBe(204);
    const code = await createChallenge(laptop);
    const { id } = await userOf(email);
    const bystander = freshEmail();
    const bystanderCookie = await signIn(bystander);
    expect((await call('PUT', '/v1/library/favorites/golf-orbit', bystanderCookie)).status).toBe(
      204,
    );

    const response = await call('DELETE', '/v1/me', phone);

    expect(response.status).toBe(204);
    expect(response.headers.get('cache-control')).toBe('private, no-store');
    expect(response.headers.getSetCookie()[0]).toMatch(/^__Host-session=; .*Max-Age=0/);
    expect((await me(laptop)).status).toBe(401);
    expect((await me(phone)).status).toBe(401);

    const tombstone = await prisma.user.findUniqueOrThrow({ where: { id } });
    expect(tombstone.email).toBeNull();
    expect(tombstone.deletedAt).toBeInstanceOf(Date);
    expect(await prisma.authIdentity.count({ where: { userId: id } })).toBe(0);
    expect(await prisma.session.count({ where: { userId: id } })).toBe(0);
    expect(await prisma.favorite.count({ where: { userId: id } })).toBe(0);
    expect(await prisma.playHistory.count({ where: { userId: id } })).toBe(0);
    expect(
      (await prisma.challenge.findUniqueOrThrow({ where: { code } })).creatorUserId,
    ).toBeNull();
    expect((await call('GET', `/v1/challenges/${code}`)).status).toBe(200);

    expect((await me(bystanderCookie)).status).toBe(200);
    expect(await prisma.favorite.count({ where: { user: { email: bystander } } })).toBe(1);
  });

  it('erases a Favorite, Recently played entry and Rating still being saved when the deletion starts', async () => {
    const email = freshEmail();
    const cookie = await signIn(email);
    const { id } = await userOf(email);
    const waitingOnLocks = async () =>
      Number(
        (
          await prisma.$queryRaw<{ waiting: bigint }[]>`
            SELECT count(*) AS waiting FROM pg_stat_activity WHERE wait_event_type = 'Lock'`
        )[0]?.waiting,
      );
    let release = () => {};
    const released = new Promise<void>((resolve) => (release = resolve));
    let locked = () => {};
    const gameLocked = new Promise<void>((resolve) => (locked = resolve));
    const lock = prisma.$transaction(
      async (db) => {
        await db.$queryRaw`SELECT id FROM games WHERE slug = 'golf-orbit' FOR UPDATE`;
        locked();
        await released;
      },
      { timeout: 60_000 },
    );
    await gameLocked;
    const saving = Promise.all([
      call('PUT', '/v1/library/favorites/golf-orbit', cookie),
      call('PUT', '/v1/library/history/golf-orbit', cookie),
      call('PUT', '/v1/ratings/golf-orbit', cookie, { value: 1 }),
    ]);
    await expect.poll(waitingOnLocks).toBe(3);
    let deleted = false;
    const deleting = call('DELETE', '/v1/me', cookie).finally(() => (deleted = true));
    await expect.poll(async () => deleted || (await waitingOnLocks()) > 3).toBe(true);
    release();
    await lock;

    expect((await deleting).status).toBe(204);
    await saving;
    expect(await prisma.favorite.count({ where: { userId: id } })).toBe(0);
    expect(await prisma.playHistory.count({ where: { userId: id } })).toBe(0);
    expect(await prisma.rating.count({ where: { userId: id } })).toBe(0);
  });

  async function writeWhileDeleting(cookie: string, write: () => Promise<Response>) {
    const waitingOnLocks = async () =>
      Number(
        (
          await prisma.$queryRaw<{ waiting: bigint }[]>`
            SELECT count(*) AS waiting FROM pg_stat_activity WHERE wait_event_type = 'Lock'`
        )[0]?.waiting,
      );
    let release = () => {};
    const released = new Promise<void>((resolve) => (release = resolve));
    let locked = () => {};
    const strikesLocked = new Promise<void>((resolve) => (locked = resolve));
    const lock = prisma.$transaction(
      async (db) => {
        await db.$executeRaw`LOCK TABLE chat_strikes IN ACCESS EXCLUSIVE MODE`;
        locked();
        await released;
      },
      { timeout: 60_000 },
    );
    await strikesLocked;
    const deleting = call('DELETE', '/v1/me', cookie);
    await expect.poll(waitingOnLocks).toBe(1);
    const writing = write();
    await expect.poll(waitingOnLocks).toBe(2);
    release();
    await lock;
    expect((await deleting).status).toBe(204);
    return writing;
  }

  async function signInNamed(chatName: string): Promise<[string, string]> {
    const email = freshEmail();
    const cookie = await signIn(email);
    expect((await call('PUT', '/v1/me/chat-name', cookie, { chatName })).status).toBe(204);
    return [cookie, (await userOf(email)).id];
  }

  async function friendLinkOf(cookie: string): Promise<string> {
    const response = await call('POST', '/v1/friend-links', cookie);
    expect(response.status).toBe(201);
    return ((await response.json()) as { data: { code: string } }).data.code;
  }

  it('erases a chat name still being saved when the deletion starts', async () => {
    const [cookie, id] = await signInNamed('Robin');

    const saving = await writeWhileDeleting(cookie, () =>
      call('PUT', '/v1/me/chat-name', cookie, { chatName: 'Robin Real Name' }),
    );

    expect(saving.status).toBe(401);
    expect((await prisma.user.findUniqueOrThrow({ where: { id } })).chatName).toBeNull();
  });

  it('keeps no friendship from a friend link accepted while the deletion runs', async () => {
    const [sender] = await signInNamed('Sender');
    const [accepter, id] = await signInNamed('Accepter');
    const code = await friendLinkOf(sender);

    const accepting = await writeWhileDeleting(accepter, () =>
      call('POST', `/v1/friend-links/${code}/accept`, accepter),
    );

    expect(accepting.status).toBe(401);
    expect(
      await prisma.friendship.count({ where: { OR: [{ userAId: id }, { userBId: id }] } }),
    ).toBe(0);
  });

  it('keeps no block made while the deletion runs', async () => {
    const [sender] = await signInNamed('Pest');
    const [blocker, id] = await signInNamed('Blocker');
    const code = await friendLinkOf(sender);

    const blocking = await writeWhileDeleting(blocker, () =>
      call('POST', `/v1/friend-links/${code}/decline`, blocker, { block: true }),
    );

    expect(blocking.status).toBe(401);
    expect(await prisma.userBlock.count({ where: { userId: id } })).toBe(0);
  });

  it('keeps no friend link made while the deletion runs', async () => {
    const [cookie, id] = await signInNamed('Linker');

    const linking = await writeWhileDeleting(cookie, () =>
      call('POST', '/v1/friend-links', cookie),
    );

    expect(linking.status).toBe(401);
    expect(await prisma.friendLink.count({ where: { userId: id } })).toBe(0);
  });

  it('does not turn activity on for an Account while its deletion runs', async () => {
    const [cookie, id] = await signInNamed('Sharer');

    const showing = await writeWhileDeleting(cookie, () =>
      call('PUT', '/v1/me/show-presence', cookie, { show: true }),
    );

    expect(showing.status).toBe(401);
    expect((await prisma.user.findUniqueOrThrow({ where: { id } })).showPresence).toBe(false);
  });

  it('keeps no chat message sent while the deletion runs', async () => {
    const [owner] = await signInNamed('Owner');
    const [cookie, id] = await signInNamed('Chatter');
    const made = await call('POST', '/v1/rooms', owner, { gameSlug: 'golf-orbit' });
    const { code } = ((await made.json()) as { data: { code: string } }).data;
    expect((await call('POST', `/v1/rooms/${code}/members`, cookie)).status).toBe(200);

    const sending = await writeWhileDeleting(cookie, async () => {
      await prisma.roomMember.updateMany({ where: { userId: id }, data: { leftAt: null } });
      return call('POST', `/v1/rooms/${code}/messages`, cookie, { body: 'still here' });
    });

    expect(sending.status).toBe(401);
    expect(await prisma.chatMessage.count({ where: { userId: id } })).toBe(0);
  });

  it('lets a deleted Account’s email sign up again as a new Account', async () => {
    const email = freshEmail();
    const before = await signIn(email);
    const { id: oldId } = await userOf(email);
    expect((await call('DELETE', '/v1/me', before)).status).toBe(204);

    const after = await signIn(email);

    const meNow = (await (await me(after)).json()) as { data: { email: string } };
    expect(meNow.data.email).toBe(email);
    const fresh = await userOf(email);
    expect(fresh.id).not.toBe(oldId);
    expect(fresh.deletedAt).toBeNull();
    expect((await call('GET', '/v1/library', after)).status).toBe(200);
  });
});
