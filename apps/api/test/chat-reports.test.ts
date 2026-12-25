import { applyMigrations, createPrismaClient, type PrismaClient } from '@wgp/db';
import { captureLogs, freePort } from '@wgp/observability/testing';
import { syncFeed } from '@wgp/worker/feed-sync';
import { PLAYGAMA, playgamaAdapter } from '@wgp/worker/playgama-source';
import playgamaSample from '@wgp/worker/playgama-sample' with { type: 'json' };
import { Redis } from 'ioredis';
import { randomBytes, randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { type FakeResend, startFakeResend } from '../../../infra/ci/fake-resend.mjs';
import { base32Decode, totpCode, totpStep } from '../src/modules/admin/totp.js';
import { signInByEmail } from './sign-in.js';
import { type StartedApi, startApi, webOrigin } from './start-api.js';
import { TestClock } from './test-clock.js';

interface Envelope<T> {
  data: T;
}

interface Evidence {
  messageId: string;
  memberId: string;
  chatName: string;
  body: string;
  sentAt: string;
  reported: boolean;
  hidden: boolean;
}

interface ChatAccess {
  state: 'ok' | 'paused' | 'removed';
  until: string | null;
}

interface ReportedAccount {
  memberId: string;
  chatName: string | null;
  openReports: { reason: string; count: number }[];
  newestAt: string;
  strikes: number;
  chatAccess: ChatAccess;
}

interface ChatReport {
  id: string;
  reason: string;
  createdAt: string;
  roomCode: string | null;
  messageId: string | null;
  evidence: Evidence[];
}

interface AccountReports {
  memberId: string;
  chatName: string | null;
  reports: ChatReport[];
  chatAccess: ChatAccess;
  strikes: { createdAt: string }[];
  nextStrike: 'pause-24h' | 'pause-7d' | 'remove';
}

interface Account {
  cookie: string;
  memberId: string;
}

const stepMs = 30_000;
const minute = 60_000;
const hour = 60 * minute;
const day = 24 * hour;

describe('Chat reports over HTTP', () => {
  let api: StartedApi;
  let prisma: PrismaClient;
  let resend: FakeResend;
  const clock = new TestClock();
  let nextIp = 1;
  let nextEmail = 1;
  let metricsUrl: string;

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

  async function signIn(chatName?: string): Promise<Account> {
    const email = `reporter${nextEmail++}@example.com`;
    const cookie = await signInByEmail(call, resend, email);
    if (chatName) {
      expect((await call('PUT', '/v1/me/chat-name', cookie, { chatName })).status).toBe(204);
    }
    const { id } = await prisma.user.findUniqueOrThrow({ where: { email } });
    return { cookie, memberId: id };
  }

  async function makeRoom(owner: Account): Promise<string> {
    const response = await call('POST', '/v1/rooms', owner.cookie, { gameSlug: 'golf-orbit' });
    expect(response.status).toBe(201);
    return ((await response.json()) as Envelope<{ code: string }>).data.code;
  }

  async function join(account: Account, code: string): Promise<void> {
    expect((await call('POST', `/v1/rooms/${code}/members`, account.cookie)).status).toBe(200);
  }

  async function roomOf(...names: string[]): Promise<{ code: string; members: Account[] }> {
    const members = await Promise.all(names.map((name) => signIn(name)));
    const [owner, ...others] = members;
    if (!owner) throw new Error('a room needs an owner');
    const code = await makeRoom(owner);
    for (const member of others) await join(member, code);
    return { code, members };
  }

  async function say(account: Account, code: string, body: string): Promise<string> {
    const room = await prisma.room.findUniqueOrThrow({ where: { code } });
    const { id } = await prisma.chatMessage.create({
      data: { roomId: room.id, userId: account.memberId, body },
    });
    return id;
  }

  const report = (account: Account | undefined, code: string, body: unknown) =>
    call('POST', `/v1/rooms/${code}/reports`, account?.cookie, body);

  async function enrolledAdmin(): Promise<string> {
    const email = `chat-admin${nextEmail++}@example.com`;
    const cookie = await signInByEmail(call, resend, email);
    await prisma.user.update({ where: { email }, data: { role: 'admin' } });
    const setup = await call('POST', '/v1/admin/second-factor/setup', cookie);
    const secret = base32Decode(((await setup.json()) as Envelope<{ key: string }>).data.key);
    const enabled = await call('POST', '/v1/admin/second-factor/enable', cookie, {
      code: totpCode(secret, totpStep(clock.now())),
    });
    expect(enabled.status).toBe(200);
    clock.advance(stepMs);
    return cookie;
  }

  async function adminRead<T>(cookie: string, path: string): Promise<T> {
    const response = await call('GET', path, cookie);
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('private, no-store');
    return (await response.json()) as T;
  }

  const reportsAbout = (cookie: string, account: Account) =>
    adminRead<Envelope<AccountReports>>(cookie, `/v1/admin/chat-reports/${account.memberId}`).then(
      ({ data }) => data,
    );

  beforeAll(async () => {
    resend = await startFakeResend();
    const metricsPort = await freePort();
    metricsUrl = `http://127.0.0.1:${metricsPort}/metrics`;
    api = await startApi([], {
      env: {
        METRICS_PORT: String(metricsPort),
        FRIEND_ROOMS: 'on',
        ROOM_VOICE: 'on',
        RESEND_BASE_URL: resend.url,
        RESEND_API_KEY: 're_test_fake',
        RESEND_FROM: 'playnest <sign-in@example.com>',
        ADMIN_TOTP_KEY: randomBytes(32).toString('base64'),
      },
      clock,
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

  it('lists the chat report reasons with their texts, cacheable', async () => {
    const response = await call('GET', '/v1/reports/chat-reasons');

    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toMatch(/^public, max-age=\d+/);
    const { data } = (await response.json()) as Envelope<{ key: string; text: string }[]>;
    expect(data.map(({ key }) => key)).toEqual([
      'bullying',
      'sexual',
      'personal-info',
      'spam',
      'under-13',
      'other',
    ]);
    for (const { text } of data) expect(text).toEqual(expect.any(String));
  });

  it('stores a message report with the 20 messages ending at the reported one as evidence, oldest first', async () => {
    const { code, members } = await roomOf('Mia', 'Leo');
    const [mia, leo] = members as [Account, Account];
    const sent: string[] = [];
    for (let n = 1; n <= 25; n += 1) {
      sent.push(await say(n % 2 === 0 ? leo : mia, code, `message ${n}`));
    }
    const reported = sent[21] ?? '';

    const response = await report(mia, code, {
      memberId: leo.memberId,
      messageId: reported,
      reason: 'bullying',
    });

    expect(response.status).toBe(202);
    expect(response.headers.get('cache-control')).toBe('private, no-store');
    expect(await response.text()).toBe('');
    const admin = await enrolledAdmin();
    const { chatName, reports } = await reportsAbout(admin, leo);
    expect(chatName).toBe('Leo');
    expect(reports).toHaveLength(1);
    const [stored] = reports as [ChatReport];
    expect(stored).toMatchObject({ reason: 'bullying', roomCode: code, messageId: reported });
    expect(stored.evidence.map(({ body }) => body)).toEqual(
      Array.from({ length: 20 }, (_, index) => `message ${index + 3}`),
    );
    expect(stored.evidence.filter((line) => line.reported)).toEqual([
      {
        messageId: reported,
        memberId: leo.memberId,
        chatName: 'Leo',
        body: 'message 22',
        sentAt: expect.any(String),
        reported: true,
        hidden: false,
      },
    ]);
    expect(stored.evidence[0]).toMatchObject({
      memberId: mia.memberId,
      chatName: 'Mia',
      reported: false,
    });
    const row = await prisma.chatReport.findFirstOrThrow({ where: { messageId: reported } });
    expect(row).toMatchObject({
      reporterUserId: mia.memberId,
      reportedUserId: leo.memberId,
      status: 'open',
    });
  });

  it('lets a member who left or was removed still report in that room', async () => {
    const { code, members } = await roomOf('Mia', 'Leo', 'Ada');
    const [mia, leo, ada] = members as [Account, Account, Account];
    const fromMia = await say(mia, code, 'go away');
    expect(
      (await call('DELETE', `/v1/rooms/${code}/members/${leo.memberId}`, mia.cookie)).status,
    ).toBe(204);
    expect((await call('DELETE', `/v1/rooms/${code}/members/me`, ada.cookie)).status).toBe(204);

    for (const reporter of [leo, ada]) {
      const response = await report(reporter, code, {
        memberId: mia.memberId,
        messageId: fromMia,
        reason: 'bullying',
      });
      expect(response.status).toBe(202);
    }
    expect(await prisma.chatReport.count({ where: { reportedUserId: mia.memberId } })).toBe(2);
  });

  it('refuses a self-report, an unknown member, a message of another room or member, and an outsider', async () => {
    const { code, members } = await roomOf('Mia', 'Leo', 'Ada');
    const [mia, leo, ada] = members as [Account, Account, Account];
    const own = await say(mia, code, 'mine');
    const fromAda = await say(ada, code, 'not leo');
    const other = await roomOf('Sam');
    const elsewhere = await say(other.members[0] as Account, other.code, 'other room');
    const outsider = await signIn('Out');
    const before = await prisma.chatReport.count();

    const self = await report(mia, code, {
      memberId: mia.memberId,
      messageId: own,
      reason: 'spam',
    });
    expect(self.status).toBe(400);
    expect(await errorCode(self)).toBe('VALIDATION_FAILED');

    for (const body of [
      { memberId: randomUUID(), reason: 'spam' },
      { memberId: outsider.memberId, reason: 'spam' },
      { memberId: leo.memberId, messageId: fromAda, reason: 'spam' },
      { memberId: leo.memberId, messageId: randomUUID(), reason: 'spam' },
      { memberId: (other.members[0] as Account).memberId, messageId: elsewhere, reason: 'spam' },
    ]) {
      const refused = await report(mia, code, body);
      expect(refused.status).toBe(404);
      expect(await errorCode(refused)).toBe('REPORT_TARGET_NOT_FOUND');
    }

    for (const body of [
      { memberId: leo.memberId, reason: 'rude' },
      { memberId: 'not-a-uuid', reason: 'spam' },
      { reason: 'spam' },
    ]) {
      const invalid = await report(mia, code, body);
      expect(invalid.status).toBe(400);
      expect(await errorCode(invalid)).toBe('VALIDATION_FAILED');
    }

    const stranger = await report(outsider, code, { memberId: leo.memberId, reason: 'spam' });
    expect(stranger.status).toBe(403);
    expect(await errorCode(stranger)).toBe('NOT_ROOM_MEMBER');
    const guest = await report(undefined, code, { memberId: leo.memberId, reason: 'spam' });
    expect(guest.status).toBe(401);
    expect(await errorCode(guest)).toBe('NOT_SIGNED_IN');
    const unknownRoom = await report(mia, 'zzzz2345', { memberId: leo.memberId, reason: 'spam' });
    expect(unknownRoom.status).toBe(404);
    expect(await errorCode(unknownRoom)).toBe('ROOM_NOT_FOUND');
    expect(await prisma.chatReport.count()).toBe(before);
  });

  it('treats a repeat report of the same message, or of the same member while one is open, as a no-op', async () => {
    const { code, members } = await roomOf('Mia', 'Leo');
    const [mia, leo] = members as [Account, Account];
    const message = await say(leo, code, 'mean');

    for (const reason of ['bullying', 'spam']) {
      const response = await report(mia, code, {
        memberId: leo.memberId,
        messageId: message,
        reason,
      });
      expect(response.status).toBe(202);
    }
    for (let attempt = 0; attempt < 2; attempt += 1) {
      expect((await report(mia, code, { memberId: leo.memberId, reason: 'other' })).status).toBe(
        202,
      );
    }

    const rows = await prisma.chatReport.findMany({ where: { reportedUserId: leo.memberId } });
    expect(rows.map(({ messageId }) => messageId).sort()).toEqual([message, null].sort());
  });

  it('answers RATE_LIMITED to the 11th report from one Account in an hour', async () => {
    const { code, members } = await roomOf('Mia', 'Leo');
    const [mia, leo] = members as [Account, Account];
    const messages: string[] = [];
    for (let n = 1; n <= 11; n += 1) messages.push(await say(leo, code, `spam ${n}`));

    for (const messageId of messages.slice(0, 10)) {
      const response = await report(mia, code, {
        memberId: leo.memberId,
        messageId,
        reason: 'spam',
      });
      expect(response.status).toBe(202);
    }
    const eleventh = await report(mia, code, {
      memberId: leo.memberId,
      messageId: messages[10],
      reason: 'spam',
    });

    expect(eleventh.status).toBe(429);
    expect(await errorCode(eleventh)).toBe('RATE_LIMITED');
    expect(await prisma.chatReport.count({ where: { reporterUserId: mia.memberId } })).toBe(10);
  });

  it('logs a report with the request ID, reporter, room and reason only', async () => {
    const { code, members } = await roomOf('Secretmia', 'Secretleo');
    const [mia, leo] = members as [Account, Account];
    const message = await say(leo, code, 'Secretmessage');

    const lines = await captureLogs(async () => {
      const response = await report(mia, code, {
        memberId: leo.memberId,
        messageId: message,
        reason: 'sexual',
      });
      expect(response.status).toBe(202);
    });

    const room = await prisma.room.findUniqueOrThrow({ where: { code } });
    const reports = lines.filter((line) => line.event === 'chat-report');
    expect(reports).toHaveLength(1);
    const { level, pid, timestamp, context, requestId, ...fields } = reports[0] ?? {};
    expect({ level, requestId }).toEqual({ level: 'log', requestId: expect.any(String) });
    expect([pid, timestamp, context]).not.toContain(undefined);
    expect(fields).toEqual({
      event: 'chat-report',
      userId: mia.memberId,
      roomId: room.id,
      reason: 'sexual',
    });
    const logged = JSON.stringify(lines);
    for (const secret of ['Secretmia', 'Secretleo', 'Secretmessage', leo.memberId, message]) {
      expect(logged).not.toContain(secret);
    }
  });

  describe('the admin chat reports queue', () => {
    it('groups open reports by reported Account with a count per reason, newest first, a page at a time', async () => {
      await prisma.chatReport.deleteMany();
      const { code, members } = await roomOf('Mia', 'Leo', 'Ada', 'Sam');
      const [mia, leo, ada, sam] = members as [Account, Account, Account, Account];
      const fromLeo = [await say(leo, code, 'one'), await say(leo, code, 'two')];
      const fromAda = await say(ada, code, 'three');
      const fromSam = await say(sam, code, 'four');
      const at = async (minutesAgo: number, messageId: string) =>
        prisma.chatReport.updateMany({
          where: { messageId },
          data: { createdAt: new Date(Date.now() - minutesAgo * minute) },
        });
      for (const [reporter, about, messageId, reason] of [
        [mia, leo, fromLeo[0], 'bullying'],
        [ada, leo, fromLeo[0], 'bullying'],
        [mia, leo, fromLeo[1], 'spam'],
        [mia, ada, fromAda, 'sexual'],
        [mia, sam, fromSam, 'other'],
      ] as const) {
        const response = await report(reporter, code, {
          memberId: about.memberId,
          messageId,
          reason,
        });
        expect(response.status).toBe(202);
      }
      await at(30, fromLeo[0] ?? '');
      await at(5, fromLeo[1] ?? '');
      await at(10, fromAda);
      await prisma.chatReport.updateMany({
        where: { messageId: fromSam },
        data: { status: 'dismissed' },
      });
      const admin = await enrolledAdmin();

      const { data, meta } = await adminRead<{
        data: ReportedAccount[];
        meta: { nextCursor: string | null };
      }>(admin, '/v1/admin/chat-reports');

      expect(meta.nextCursor).toBeNull();
      expect(data).toEqual([
        {
          memberId: leo.memberId,
          chatName: 'Leo',
          openReports: [
            { reason: 'bullying', count: 2 },
            { reason: 'spam', count: 1 },
          ],
          newestAt: expect.any(String),
          strikes: 0,
          chatAccess: { state: 'ok', until: null },
        },
        {
          memberId: ada.memberId,
          chatName: 'Ada',
          openReports: [{ reason: 'sexual', count: 1 }],
          newestAt: expect.any(String),
          strikes: 0,
          chatAccess: { state: 'ok', until: null },
        },
      ]);
      expect(Date.now() - Date.parse(data[0]?.newestAt ?? '')).toBeGreaterThanOrEqual(5 * minute);
      expect(Date.now() - Date.parse(data[0]?.newestAt ?? '')).toBeLessThan(6 * minute);

      const first = await adminRead<{
        data: ReportedAccount[];
        meta: { nextCursor: string | null };
      }>(admin, '/v1/admin/chat-reports?limit=1');
      expect(first.data.map(({ memberId }) => memberId)).toEqual([leo.memberId]);
      const second = await adminRead<{
        data: ReportedAccount[];
        meta: { nextCursor: string | null };
      }>(admin, `/v1/admin/chat-reports?limit=1&cursor=${first.meta.nextCursor ?? ''}`);
      expect(second.data.map(({ memberId }) => memberId)).toEqual([ada.memberId]);
      expect(second.meta.nextCursor).toBeNull();

      const bad = await call('GET', '/v1/admin/chat-reports?cursor=nonsense', admin);
      expect(bad.status).toBe(400);
      expect(await errorCode(bad)).toBe('VALIDATION_FAILED');
    });

    it("shows an Account's open reports newest first, each with its room and evidence", async () => {
      const { code, members } = await roomOf('Mia', 'Leo');
      const [mia, leo] = members as [Account, Account];
      const older = await say(leo, code, 'first');
      const newer = await say(leo, code, 'second');
      await report(mia, code, { memberId: leo.memberId, messageId: older, reason: 'spam' });
      await report(mia, code, {
        memberId: leo.memberId,
        messageId: newer,
        reason: 'personal-info',
      });
      await prisma.chatReport.updateMany({
        where: { messageId: older },
        data: { createdAt: new Date(Date.now() - minute) },
      });
      const admin = await enrolledAdmin();

      const { memberId, reports } = await reportsAbout(admin, leo);

      expect(memberId).toBe(leo.memberId);
      expect(
        reports.map(({ reason, messageId, roomCode }) => ({ reason, messageId, roomCode })),
      ).toEqual([
        { reason: 'personal-info', messageId: newer, roomCode: code },
        { reason: 'spam', messageId: older, roomCode: code },
      ]);
      expect(reports[0]?.evidence.map(({ body, reported }) => [body, reported])).toEqual([
        ['first', false],
        ['second', true],
      ]);
      expect((await reportsAbout(admin, mia)).reports).toEqual([]);
    });

    it('answers non-admins with the guard', async () => {
      const id = randomUUID();
      for (const path of ['/v1/admin/chat-reports', `/v1/admin/chat-reports/${id}`]) {
        const guest = await call('GET', path);
        expect(guest.status).toBe(401);
        expect(await errorCode(guest)).toBe('NOT_SIGNED_IN');

        const player = await call('GET', path, (await signIn()).cookie);
        expect(player.status).toBe(404);
        expect(await errorCode(player)).toBe('NOT_FOUND');
      }
      const email = `unverified${nextEmail++}@example.com`;
      const unverified = await signInByEmail(call, resend, email);
      await prisma.user.update({ where: { email }, data: { role: 'admin' } });
      const refused = await call('GET', '/v1/admin/chat-reports', unverified);
      expect(refused.status).toBe(403);
      expect(await errorCode(refused)).toBe('SECOND_FACTOR_SETUP_REQUIRED');

      const admin = await enrolledAdmin();
      const invalid = await call('GET', '/v1/admin/chat-reports/not-a-uuid', admin);
      expect(invalid.status).toBe(400);
      expect(await errorCode(invalid)).toBe('VALIDATION_FAILED');
    });
  });

  describe('admin decisions on chat reports', () => {
    let admin: string;
    let adminUserId: string;

    beforeAll(async () => {
      admin = await enrolledAdmin();
      ({ id: adminUserId } = await prisma.user.findFirstOrThrow({
        where: { role: 'admin', secondFactor: { enabledAt: { not: null } } },
        orderBy: { createdAt: 'desc' },
      }));
    });

    async function decide(method: string, path: string, body?: unknown): Promise<void> {
      const response = await call(method, path, admin, body);
      expect(response.status, await response.clone().text()).toBe(204);
      expect(response.headers.get('cache-control')).toBe('private, no-store');
    }

    const actionsOn = (account: Account) =>
      prisma.adminAction.findMany({
        where: { targetUserId: account.memberId },
        orderBy: { id: 'asc' },
        select: { action: true, userId: true },
      });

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

    async function reportedMessage(
      reporter: Account,
      about: Account,
      code: string,
      body = 'mean',
    ): Promise<string> {
      const messageId = await say(about, code, body);
      const response = await report(reporter, code, {
        memberId: about.memberId,
        messageId,
        reason: 'bullying',
      });
      expect(response.status).toBe(202);
      return messageId;
    }

    const historyOf = async (account: Account, code: string) => {
      const response = await call('GET', `/v1/rooms/${code}/messages`, account.cookie);
      expect(response.status).toBe(200);
      return ((await response.json()) as Envelope<{ id: string }[]>).data.map(({ id }) => id);
    };

    it('dismisses every open report of that Account and only those, once', async () => {
      const { code, members } = await roomOf('Mia', 'Leo', 'Ada');
      const [mia, leo, ada] = members as [Account, Account, Account];
      const fromLeo = await reportedMessage(mia, leo, code);
      await reportedMessage(ada, leo, code);
      expect((await report(mia, code, { memberId: leo.memberId, reason: 'other' })).status).toBe(
        202,
      );
      await reportedMessage(mia, ada, code);

      await decide('POST', `/v1/admin/chat-reports/${leo.memberId}/dismiss`);

      const aboutLeo = await prisma.chatReport.findMany({
        where: { reportedUserId: leo.memberId },
      });
      expect(aboutLeo).toHaveLength(3);
      for (const row of aboutLeo) {
        expect(row.status).toBe('dismissed');
        expect(row.resolvedAt).toBeInstanceOf(Date);
      }
      expect(
        await prisma.chatReport.count({ where: { reportedUserId: ada.memberId, status: 'open' } }),
      ).toBe(1);
      expect(
        (await prisma.chatMessage.findUniqueOrThrow({ where: { id: fromLeo } })).hiddenAt,
      ).toBeNull();
      expect(await prisma.chatStrike.count({ where: { userId: leo.memberId } })).toBe(0);
      expect(await actionsOn(leo)).toEqual([{ action: 'dismissChatReports', userId: adminUserId }]);

      await decide('POST', `/v1/admin/chat-reports/${leo.memberId}/dismiss`);
      expect(await actionsOn(leo)).toHaveLength(1);
      expect((await reportsAbout(admin, leo)).reports).toEqual([]);
    });

    it('gives a strike that upholds the open reports, hides the reported messages for everyone and pauses chat for 24 hours', async () => {
      const { code, members } = await roomOf('Mia', 'Leo', 'Ada');
      const [mia, leo, ada] = members as [Account, Account, Account];
      const reported = await reportedMessage(mia, leo, code, 'reported one');
      const alsoReported = await reportedMessage(ada, leo, code, 'reported two');
      const unreported = await say(leo, code, 'fine');
      expect((await report(mia, code, { memberId: leo.memberId, reason: 'other' })).status).toBe(
        202,
      );
      await reportedMessage(mia, ada, code);
      const room = await prisma.room.findUniqueOrThrow({ where: { code } });
      expect((await reportsAbout(admin, leo)).nextStrike).toBe('pause-24h');

      const events = await published(
        () => decide('POST', `/v1/admin/chat-reports/${leo.memberId}/strike`),
        2,
      );

      expect(
        events
          .filter(({ type }) => type === 'message-hidden')
          .sort((a, b) => String(a.messageId).localeCompare(String(b.messageId))),
      ).toEqual(
        [reported, alsoReported].sort().map((messageId) => ({
          v: 1,
          type: 'message-hidden',
          roomId: room.id,
          messageId,
        })),
      );
      const rows = await prisma.chatReport.findMany({ where: { reportedUserId: leo.memberId } });
      expect(rows.map(({ status }) => status)).toEqual(['upheld', 'upheld', 'upheld']);
      expect(
        await prisma.chatReport.count({ where: { reportedUserId: ada.memberId, status: 'open' } }),
      ).toBe(1);
      const hidden = await prisma.chatMessage.findMany({
        where: { roomId: room.id, hiddenAt: { not: null } },
        select: { id: true },
      });
      expect(hidden.map(({ id }) => id).sort()).toEqual([reported, alsoReported].sort());
      for (const viewer of [mia, ada]) {
        const history = await historyOf(viewer, code);
        expect(history).toContain(unreported);
        expect(history).not.toContain(reported);
        expect(history).not.toContain(alsoReported);
      }
      const user = await prisma.user.findUniqueOrThrow({ where: { id: leo.memberId } });
      expect(user.chatPausedUntil?.toISOString()).toBe(
        new Date(clock.now().getTime() + day).toISOString(),
      );
      expect(user.chatRemovedAt).toBeNull();
      const account = await reportsAbout(admin, leo);
      expect(account.chatAccess).toEqual({
        state: 'paused',
        until: new Date(clock.now().getTime() + day).toISOString(),
      });
      expect(account.strikes).toEqual([{ createdAt: clock.now().toISOString() }]);
      expect(account.nextStrike).toBe('pause-7d');
      expect(await prisma.chatStrike.findMany({ where: { userId: leo.memberId } })).toEqual([
        expect.objectContaining({ adminUserId: adminUserId }),
      ]);
      expect(await actionsOn(leo)).toEqual([{ action: 'chatStrike', userId: adminUserId }]);

      await decide('POST', `/v1/admin/chat-reports/${leo.memberId}/strike`);
      expect(await prisma.chatStrike.count({ where: { userId: leo.memberId } })).toBe(1);
      expect(await actionsOn(leo)).toHaveLength(1);
    });

    it('climbs the ladder: 24 hours, then 7 days, then removed, and a strike older than 180 days does not count', async () => {
      const { code, members } = await roomOf('Mia', 'Leo');
      const [mia, leo] = members as [Account, Account];
      await prisma.chatStrike.create({
        data: {
          userId: leo.memberId,
          adminUserId: adminUserId,
          createdAt: new Date(clock.now().getTime() - 181 * day),
        },
      });
      const strike = async () => {
        await reportedMessage(mia, leo, code);
        await decide('POST', `/v1/admin/chat-reports/${leo.memberId}/strike`);
        return prisma.user.findUniqueOrThrow({ where: { id: leo.memberId } });
      };
      const at = (offset: number) => new Date(clock.now().getTime() + offset);

      const first = await strike();
      expect(first.chatPausedUntil).toEqual(at(day));
      expect(first.chatRemovedAt).toBeNull();

      await prisma.chatStrike.updateMany({
        where: { userId: leo.memberId, createdAt: clock.now() },
        data: { createdAt: new Date(clock.now().getTime() - 10 * day) },
      });
      const second = await strike();
      expect(second.chatPausedUntil).toEqual(at(7 * day));
      expect(second.chatRemovedAt).toBeNull();
      expect((await reportsAbout(admin, leo)).nextStrike).toBe('remove');

      await prisma.chatStrike.updateMany({
        where: { userId: leo.memberId, createdAt: clock.now() },
        data: { createdAt: new Date(clock.now().getTime() - 2 * day) },
      });
      const third = await strike();
      expect(third.chatRemovedAt).toEqual(at(0));
      const account = await reportsAbout(admin, leo);
      expect(account.chatAccess).toEqual({ state: 'removed', until: null });
      expect(account.strikes).toHaveLength(3);

      await reportedMessage(mia, leo, code);
      const [row] = (
        await adminRead<{ data: ReportedAccount[] }>(admin, '/v1/admin/chat-reports')
      ).data.filter(({ memberId }) => memberId === leo.memberId);
      expect(row).toMatchObject({ strikes: 3, chatAccess: { state: 'removed', until: null } });
      expect((await actionsOn(leo)).map(({ action }) => action)).toEqual([
        'chatStrike',
        'chatStrike',
        'chatStrike',
      ]);
    });

    it('removes chat access now without a strike and restores it keeping the strikes, each once', async () => {
      const { code, members } = await roomOf('Mia', 'Leo');
      const [mia, leo] = members as [Account, Account];
      await reportedMessage(mia, leo, code);
      const access = `/v1/admin/accounts/${leo.memberId}/chat-access`;

      await decide('POST', access, { action: 'remove' });
      await decide('POST', access, { action: 'remove' });

      const removed = await prisma.user.findUniqueOrThrow({ where: { id: leo.memberId } });
      expect(removed.chatRemovedAt).toEqual(clock.now());
      expect(await prisma.chatStrike.count({ where: { userId: leo.memberId } })).toBe(0);
      expect(
        await prisma.chatReport.count({ where: { reportedUserId: leo.memberId, status: 'open' } }),
      ).toBe(1);
      expect((await reportsAbout(admin, leo)).chatAccess).toEqual({
        state: 'removed',
        until: null,
      });

      await decide('POST', `/v1/admin/chat-reports/${leo.memberId}/strike`);
      await decide('POST', access, { action: 'restore' });
      await decide('POST', access, { action: 'restore' });

      const restored = await prisma.user.findUniqueOrThrow({ where: { id: leo.memberId } });
      expect(restored.chatRemovedAt).toBeNull();
      expect(restored.chatPausedUntil).toBeNull();
      expect(await prisma.chatStrike.count({ where: { userId: leo.memberId } })).toBe(1);
      expect((await reportsAbout(admin, leo)).chatAccess).toEqual({ state: 'ok', until: null });
      expect((await actionsOn(leo)).map(({ action }) => action)).toEqual([
        'removeChatAccess',
        'chatStrike',
        'restoreChatAccess',
      ]);

      const invalid = await call('POST', access, admin, { action: 'ban' });
      expect(invalid.status).toBe(400);
      expect(await errorCode(invalid)).toBe('VALIDATION_FAILED');
      const unknown = await call('POST', `/v1/admin/accounts/${randomUUID()}/chat-access`, admin, {
        action: 'remove',
      });
      expect(unknown.status).toBe(404);
      expect(await errorCode(unknown)).toBe('NOT_FOUND');
    });

    it('clears a chat name once', async () => {
      const leo = await signIn('Rudename');
      const path = `/v1/admin/accounts/${leo.memberId}/chat-name`;

      await decide('DELETE', path);
      await decide('DELETE', path);

      expect(
        (await prisma.user.findUniqueOrThrow({ where: { id: leo.memberId } })).chatName,
      ).toBeNull();
      expect(await actionsOn(leo)).toEqual([{ action: 'clearChatName', userId: adminUserId }]);
      const unknown = await call('DELETE', `/v1/admin/accounts/${randomUUID()}/chat-name`, admin);
      expect(unknown.status).toBe(404);
      expect(await errorCode(unknown)).toBe('NOT_FOUND');
    });

    it('hides one message for everyone, live, keeps it marked in the evidence, and only once', async () => {
      const { code, members } = await roomOf('Mia', 'Leo');
      const [mia, leo] = members as [Account, Account];
      const reported = await reportedMessage(mia, leo, code, 'nasty');
      const room = await prisma.room.findUniqueOrThrow({ where: { code } });

      const events = await published(() =>
        decide('POST', `/v1/admin/chat-messages/${reported}/hide`),
      );

      expect(events).toEqual([
        { v: 1, type: 'message-hidden', roomId: room.id, messageId: reported },
      ]);
      expect(await historyOf(mia, code)).not.toContain(reported);
      const [open] = (await reportsAbout(admin, leo)).reports;
      expect(open?.evidence.find(({ messageId }) => messageId === reported)).toMatchObject({
        body: 'nasty',
        reported: true,
        hidden: true,
      });
      expect(open?.evidence.filter(({ hidden }) => hidden)).toHaveLength(1);
      expect(await actionsOn(leo)).toEqual([{ action: 'hideChatMessage', userId: adminUserId }]);

      await decide('POST', `/v1/admin/chat-messages/${reported}/hide`);
      expect(await actionsOn(leo)).toHaveLength(1);

      const later = await say(leo, code, 'after');
      await call('POST', `/v1/admin/chat-messages/${later}/hide`, admin);
      const second = await report(mia, code, {
        memberId: leo.memberId,
        messageId: later,
        reason: 'spam',
      });
      expect(second.status).toBe(202);
      const snapshot = (await reportsAbout(admin, leo)).reports.find(
        ({ messageId }) => messageId === later,
      );
      expect(snapshot?.evidence.at(-1)).toMatchObject({ messageId: later, hidden: true });

      const unknown = await call('POST', `/v1/admin/chat-messages/${randomUUID()}/hide`, admin);
      expect(unknown.status).toBe(404);
      expect(await errorCode(unknown)).toBe('NOT_FOUND');
      const invalid = await call('POST', '/v1/admin/chat-messages/not-a-uuid/hide', admin);
      expect(invalid.status).toBe(400);
      expect(await errorCode(invalid)).toBe('VALIDATION_FAILED');
    });

    const suspension = async (response: Response) => {
      expect(response.status, await response.clone().text()).toBe(403);
      const { error } = (await response.json()) as {
        error: { code: string; details?: { field: string; message: string }[] };
      };
      const until = error.details?.find(({ field }) => field === 'until')?.message;
      return { code: error.code, until: until ?? null };
    };

    const chatAccessIn = async (account: Account, code: string) => {
      const response = await call('GET', `/v1/rooms/${code}/me`, account.cookie);
      expect(response.status).toBe(200);
      return ((await response.json()) as Envelope<{ chatAccess: ChatAccess }>).data.chatAccess;
    };

    const roomActions = (account: Account, code: string) => [
      () => call('POST', '/v1/rooms', account.cookie, { gameSlug: 'golf-orbit' }),
      () => call('POST', `/v1/rooms/${code}/members`, account.cookie),
      () => call('POST', `/v1/rooms/${code}/messages`, account.cookie, { body: 'hello' }),
      () => call('POST', `/v1/rooms/${code}/ticket`, account.cookie),
    ];

    it('answers CHAT_SUSPENDED with the end of the pause on create, join, send and ticket, and lets all four through once it has passed', async () => {
      const { code, members } = await roomOf('Mia', 'Leo');
      const [mia, leo] = members as [Account, Account];
      const elsewhere = await makeRoom(mia);
      await reportedMessage(mia, leo, code);
      await decide('POST', `/v1/admin/chat-reports/${leo.memberId}/strike`);
      const until = new Date(clock.now().getTime() + day).toISOString();

      for (const target of [code, elsewhere]) {
        for (const act of roomActions(leo, target)) {
          expect(await suspension(await act())).toEqual({ code: 'CHAT_SUSPENDED', until });
        }
      }
      expect(await chatAccessIn(leo, code)).toEqual({ state: 'paused', until });
      expect(await chatAccessIn(mia, code)).toEqual({ state: 'ok', until: null });

      await prisma.user.update({
        where: { id: leo.memberId },
        data: { chatPausedUntil: new Date(clock.now().getTime() - minute) },
      });

      const [create, joining, send, ticket] = roomActions(leo, elsewhere) as [
        () => Promise<Response>,
        () => Promise<Response>,
        () => Promise<Response>,
        () => Promise<Response>,
      ];
      expect((await create()).status).toBe(201);
      expect((await joining()).status).toBe(200);
      expect((await send()).status).toBe(201);
      expect((await ticket()).status).toBe(201);
      expect(await chatAccessIn(leo, elsewhere)).toEqual({ state: 'ok', until: null });
    });

    it('answers CHAT_SUSPENDED without an end to a removed Account on create, join, send and ticket', async () => {
      const { code, members } = await roomOf('Mia', 'Leo');
      const [, leo] = members as [Account, Account];
      await decide('POST', `/v1/admin/accounts/${leo.memberId}/chat-access`, { action: 'remove' });

      for (const act of roomActions(leo, code)) {
        expect(await suspension(await act())).toEqual({ code: 'CHAT_SUSPENDED', until: null });
      }
      expect(await chatAccessIn(leo, code)).toEqual({ state: 'removed', until: null });
    });

    it('answers CHAT_SUSPENDED on joining Voice while paused, with the end of the pause, and without one once removed', async () => {
      const { code, members } = await roomOf('Mia', 'Leo');
      const [mia, leo] = members as [Account, Account];
      const joinVoice = () =>
        call('POST', `/v1/rooms/${code}/voice?callId=${randomUUID()}`, leo.cookie);
      await reportedMessage(mia, leo, code);
      await decide('POST', `/v1/admin/chat-reports/${leo.memberId}/strike`);
      const until = new Date(clock.now().getTime() + day).toISOString();

      expect(await suspension(await joinVoice())).toEqual({ code: 'CHAT_SUSPENDED', until });

      await decide('POST', `/v1/admin/accounts/${leo.memberId}/chat-access`, { action: 'remove' });
      expect(await suspension(await joinVoice())).toEqual({ code: 'CHAT_SUSPENDED', until: null });
    });

    it('takes a sanctioned Account out of Voice at once: voice-left before member-left, and the seat is gone', async () => {
      const { code, members } = await roomOf('Mia', 'Leo', 'Ada');
      const [mia, leo, ada] = members as [Account, Account, Account];
      const room = await prisma.room.findUniqueOrThrow({ where: { code } });
      for (const account of [mia, leo]) {
        const seat = `/v1/rooms/${code}/voice?callId=${randomUUID()}`;
        expect((await call('POST', seat, account.cookie)).status).toBe(200);
      }
      await reportedMessage(mia, leo, code);

      const events = await published(
        () => decide('POST', `/v1/admin/chat-reports/${leo.memberId}/strike`),
        3,
      );

      expect(events.filter(({ type }) => type !== 'message-hidden')).toEqual([
        { v: 1, type: 'voice-left', roomId: room.id, memberId: leo.memberId },
        { v: 1, type: 'member-left', roomId: room.id, memberId: leo.memberId },
      ]);
      const seen = await call('GET', `/v1/rooms/${code}/me`, ada.cookie);
      expect(((await seen.json()) as Envelope<{ voice: string[] }>).data.voice).toEqual([
        mia.memberId,
      ]);
    });

    it('takes a sanctioned Account out of every open room: hands ownership on, closes a room it was last in, and tells each room', async () => {
      const [leo, mia, ada] = await Promise.all([signIn('Leo'), signIn('Mia'), signIn('Ada')]);
      const owned = await makeRoom(leo);
      await join(mia, owned);
      await join(ada, owned);
      const joined = await makeRoom(ada);
      await join(leo, joined);
      const alone = await makeRoom(leo);
      const left = await makeRoom(leo);
      await join(mia, left);
      await call('DELETE', `/v1/rooms/${left}/members/me`, leo.cookie);
      await reportedMessage(mia, leo, owned);
      const rooms = new Map(
        await Promise.all(
          [owned, joined, alone, left].map(
            async (code) =>
              [code, (await prisma.room.findUniqueOrThrow({ where: { code } })).id] as const,
          ),
        ),
      );

      const events = await published(
        () => decide('POST', `/v1/admin/chat-reports/${leo.memberId}/strike`),
        6,
      );

      const byRoom = (code: string) =>
        events.filter(
          ({ roomId, type }) => roomId === rooms.get(code) && type !== 'message-hidden',
        );
      expect(byRoom(owned)).toEqual([
        { v: 1, type: 'member-left', roomId: rooms.get(owned), memberId: leo.memberId },
        { v: 1, type: 'owner-changed', roomId: rooms.get(owned), ownerId: mia.memberId },
      ]);
      expect(byRoom(joined)).toEqual([
        { v: 1, type: 'member-left', roomId: rooms.get(joined), memberId: leo.memberId },
      ]);
      expect(byRoom(alone)).toEqual([
        { v: 1, type: 'member-left', roomId: rooms.get(alone), memberId: leo.memberId },
        { v: 1, type: 'room-closed', roomId: rooms.get(alone) },
      ]);
      expect(byRoom(left)).toEqual([]);
      expect(
        await prisma.roomMember.count({
          where: { userId: leo.memberId, leftAt: null, removedAt: null },
        }),
      ).toBe(0);
      expect(await prisma.room.findUniqueOrThrow({ where: { code: owned } })).toMatchObject({
        ownerUserId: mia.memberId,
        closedAt: null,
      });
      expect(
        (await prisma.room.findUniqueOrThrow({ where: { code: alone } })).closedAt,
      ).toBeInstanceOf(Date);
      expect((await prisma.room.findUniqueOrThrow({ where: { code: joined } })).ownerUserId).toBe(
        ada.memberId,
      );
    });

    it('takes an Account out of its open rooms when chat access is removed now, and only then', async () => {
      const { code, members } = await roomOf('Mia', 'Leo');
      const [, leo] = members as [Account, Account];
      const room = await prisma.room.findUniqueOrThrow({ where: { code } });
      const access = `/v1/admin/accounts/${leo.memberId}/chat-access`;

      const events = await published(() => decide('POST', access, { action: 'remove' }));

      expect(events).toEqual([
        { v: 1, type: 'member-left', roomId: room.id, memberId: leo.memberId },
      ]);
      await decide('POST', access, { action: 'restore' });
      expect(
        await prisma.roomMember.findUniqueOrThrow({
          where: { roomId_userId: { roomId: room.id, userId: leo.memberId } },
        }),
      ).toMatchObject({ leftAt: expect.any(Date), removedAt: null });
      expect((await call('POST', `/v1/rooms/${code}/members`, leo.cookie)).status).toBe(200);
    });

    it('answers non-admins with the guard and changes nothing', async () => {
      const { code, members } = await roomOf('Mia', 'Leo');
      const [mia, leo] = members as [Account, Account];
      const message = await reportedMessage(mia, leo, code);
      const decisions: [string, string, unknown?][] = [
        ['POST', `/v1/admin/chat-reports/${leo.memberId}/dismiss`],
        ['POST', `/v1/admin/chat-reports/${leo.memberId}/strike`],
        ['POST', `/v1/admin/chat-messages/${message}/hide`],
        ['POST', `/v1/admin/accounts/${leo.memberId}/chat-access`, { action: 'remove' }],
        ['DELETE', `/v1/admin/accounts/${leo.memberId}/chat-name`],
      ];
      const player = (await signIn()).cookie;
      const email = `unverified${nextEmail++}@example.com`;
      const unverified = await signInByEmail(call, resend, email);
      await prisma.user.update({ where: { email }, data: { role: 'admin' } });

      for (const [method, path, body] of decisions) {
        const guest = await call(method, path, undefined, body);
        expect(guest.status).toBe(401);
        expect(await errorCode(guest)).toBe('NOT_SIGNED_IN');
        const asPlayer = await call(method, path, player, body);
        expect(asPlayer.status).toBe(404);
        expect(await errorCode(asPlayer)).toBe('NOT_FOUND');
        const notEnrolled = await call(method, path, unverified, body);
        expect(notEnrolled.status).toBe(403);
        expect(await errorCode(notEnrolled)).toBe('SECOND_FACTOR_SETUP_REQUIRED');
        const elsewhere = await fetch(`${api.baseUrl}${path}`, {
          method,
          headers: {
            origin: 'https://elsewhere.example',
            cookie: admin,
            ...(body === undefined ? {} : { 'content-type': 'application/json' }),
          },
          body: body === undefined ? undefined : JSON.stringify(body),
        });
        expect(elsewhere.status).toBe(403);
        expect(await errorCode(elsewhere)).toBe('FORBIDDEN_ORIGIN');
      }

      expect(await actionsOn(leo)).toEqual([]);
      const user = await prisma.user.findUniqueOrThrow({ where: { id: leo.memberId } });
      expect(user).toMatchObject({ chatName: 'Leo', chatRemovedAt: null, chatPausedUntil: null });
      expect(
        await prisma.chatReport.count({ where: { reportedUserId: leo.memberId, status: 'open' } }),
      ).toBe(1);
    });
  });

  describe('deleting an Account', () => {
    it('removes its blocks both ways, its evidence lines and its strikes, closes reports about it, keeps the reports it made and logs none of it', async () => {
      const { code, members } = await roomOf('Mia', 'Leo', 'Ada');
      const [mia, leo, ada] = members as [Account, Account, Account];
      await say(mia, code, 'hi all');
      const leoLine = await say(leo, code, 'leo was here');
      const adaLine = await say(ada, code, 'ada says hi');
      expect(
        (await report(mia, code, { memberId: leo.memberId, messageId: leoLine, reason: 'spam' }))
          .status,
      ).toBe(202);
      expect((await report(ada, code, { memberId: mia.memberId, reason: 'bullying' })).status).toBe(
        202,
      );
      expect(
        (await report(leo, code, { memberId: ada.memberId, messageId: adaLine, reason: 'other' }))
          .status,
      ).toBe(202);
      const upheld = await prisma.chatReport.create({
        data: {
          reportedUserId: leo.memberId,
          reporterUserId: ada.memberId,
          reason: 'spam',
          status: 'upheld',
          resolvedAt: new Date(clock.now().getTime() - day),
          evidence: [],
        },
      });
      for (const [account, blocked] of [
        [leo, mia],
        [ada, leo],
        [mia, ada],
      ] as const) {
        expect(
          (await call('PUT', `/v1/me/blocks/${blocked.memberId}`, account.cookie)).status,
        ).toBe(204);
      }
      await prisma.chatStrike.create({
        data: { userId: leo.memberId, adminUserId: ada.memberId },
      });
      await prisma.chatStrike.create({
        data: { userId: mia.memberId, adminUserId: ada.memberId },
      });

      const lines = await captureLogs(async () => {
        expect((await call('DELETE', '/v1/me', leo.cookie)).status).toBe(204);
      });

      const logged = JSON.stringify(lines);
      for (const secret of [
        'Mia',
        'Ada',
        'leo was here',
        'ada says hi',
        mia.memberId,
        ada.memberId,
      ]) {
        expect(logged).not.toContain(secret);
      }

      const involvingLeo = { OR: [{ userId: leo.memberId }, { blockedUserId: leo.memberId }] };
      expect(await prisma.userBlock.count({ where: involvingLeo })).toBe(0);
      expect(
        await prisma.userBlock.count({
          where: { userId: mia.memberId, blockedUserId: ada.memberId },
        }),
      ).toBe(1);
      expect(await prisma.chatStrike.count({ where: { userId: leo.memberId } })).toBe(0);
      expect(await prisma.chatStrike.count({ where: { userId: mia.memberId } })).toBe(1);
      const about = await prisma.chatReport.findMany({
        where: { reportedUserId: leo.memberId },
        orderBy: { createdAt: 'asc' },
      });
      expect(about).toHaveLength(2);
      for (const row of about) expect(row.evidence).toBeNull();
      expect(about.find(({ id }) => id === upheld.id)?.status).toBe('upheld');
      const closed = about.find(({ id }) => id !== upheld.id);
      expect(closed?.status).toBe('dismissed');
      expect(closed?.resolvedAt).toEqual(clock.now());
      const aboutMia = await prisma.chatReport.findFirstOrThrow({
        where: { reportedUserId: mia.memberId, reporterUserId: ada.memberId },
      });
      expect(aboutMia.status).toBe('open');
      expect((aboutMia.evidence as unknown as Evidence[]).map(({ body }) => body)).toEqual([
        'hi all',
        'ada says hi',
      ]);
      const madeByLeo = await prisma.chatReport.findFirstOrThrow({
        where: { reporterUserId: leo.memberId },
      });
      expect(madeByLeo.status).toBe('open');
      expect(madeByLeo.reportedUserId).toBe(ada.memberId);
      expect((madeByLeo.evidence as unknown as Evidence[]).map(({ body }) => body)).toEqual([
        'hi all',
        'ada says hi',
      ]);
    });
  });

  describe('the oldest open chat report metric', () => {
    const oldestOpen = async () => {
      const body = await (await fetch(metricsUrl)).text();
      const line = body
        .split('\n')
        .find((text) => text.startsWith('wgp_chat_reports_oldest_open_seconds '));
      return Number(line?.split(' ')[1]);
    };

    it('reads 0 with no open report and grows with the oldest one', async () => {
      await prisma.chatReport.updateMany({
        where: { status: 'open' },
        data: { status: 'dismissed' },
      });
      expect(await oldestOpen()).toBe(0);

      const { code, members } = await roomOf('Mia', 'Leo');
      const [mia, leo] = members as [Account, Account];
      const older = await say(leo, code, 'one');
      const newer = await say(leo, code, 'two');
      for (const messageId of [older, newer]) {
        await report(mia, code, { memberId: leo.memberId, messageId, reason: 'spam' });
      }
      await prisma.chatReport.updateMany({
        where: { messageId: older },
        data: { createdAt: new Date(Date.now() - 2 * hour) },
      });

      const seconds = await oldestOpen();
      expect(seconds).toBeGreaterThanOrEqual(2 * 3600);
      expect(seconds).toBeLessThan(2 * 3600 + 60);
    });
  });
});
