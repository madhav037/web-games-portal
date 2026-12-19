import { applyMigrations, createPrismaClient, type PrismaClient } from '@wgp/db';
import { captureLogs } from '@wgp/observability/testing';
import { syncFeed } from '@wgp/worker/feed-sync';
import { PLAYGAMA, playgamaAdapter } from '@wgp/worker/playgama-source';
import playgamaSample from '@wgp/worker/playgama-sample' with { type: 'json' };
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
}

interface ReportedAccount {
  memberId: string;
  chatName: string | null;
  openReports: { reason: string; count: number }[];
  newestAt: string;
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
}

interface Account {
  cookie: string;
  memberId: string;
}

const stepMs = 30_000;
const minute = 60_000;

describe('Chat reports over HTTP', () => {
  let api: StartedApi;
  let prisma: PrismaClient;
  let resend: FakeResend;
  const clock = new TestClock();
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
    api = await startApi([], {
      env: {
        FRIEND_ROOMS: 'on',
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
        },
        {
          memberId: ada.memberId,
          chatName: 'Ada',
          openReports: [{ reason: 'sexual', count: 1 }],
          newestAt: expect.any(String),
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
});
