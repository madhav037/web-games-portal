import { createHash } from 'node:crypto';
import { applyMigrations, createPrismaClient, type PrismaClient } from '@wgp/db';
import { Redis } from 'ioredis';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { type FakeResend, startFakeResend } from '../../../infra/ci/fake-resend.mjs';
import { captureLogs } from '@wgp/observability/testing';
import { TestClock } from './test-clock.js';
import { type StartedApi, startApi, webOrigin } from './start-api.js';

const day = 24 * 60 * 60 * 1000;
const linkKeyFor = (token: string) =>
  `email-link:${createHash('sha256').update(token).digest('hex')}`;
const sessionCookie = /^__Host-session=([A-Za-z0-9_-]{43}); /;

describe('Email-link sign-in over HTTP', () => {
  let api: StartedApi;
  let prisma: PrismaClient;
  let resend: FakeResend;
  const clock = new TestClock();
  let nextIp = 1;
  let nextEmail = 1;

  const freshIp = () => `198.51.100.${nextIp++}`;
  const freshEmail = () => `player${nextEmail++}@example.com`;

  function post(path: string, body: unknown, headers: Record<string, string> = {}) {
    return fetch(`${api.baseUrl}${path}`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-forwarded-for': freshIp(),
        ...headers,
      },
      body: JSON.stringify(body),
    });
  }

  const requestLink = (email: string, extra: object = { ageConfirmed: true }, ip = freshIp()) =>
    post('/v1/auth/email-link', { email, ...extra }, { 'x-forwarded-for': ip });

  function lastToken(email: string): string {
    const sent = resend.emails.filter((mail) => mail.to.includes(email)).at(-1);
    const link = sent?.text.match(/https?:\S+/)?.[0];
    if (!link) throw new Error(`No sign-in email for ${email}`);
    const url = new URL(link);
    expect(url.origin + url.pathname).toBe(`${webOrigin}/sign-in/confirm`);
    return url.searchParams.get('token') ?? '';
  }

  const confirm = (token: string, extra: object = {}, ip = freshIp()) =>
    post('/v1/auth/email-link/confirm', { token, ...extra }, { 'x-forwarded-for': ip });

  function cookieOf(response: Response): string {
    const cookie = response.headers.getSetCookie().find((value) => sessionCookie.test(value));
    if (!cookie) throw new Error('No session cookie');
    return cookie;
  }

  const sessionOf = (response: Response) => cookieOf(response).split(';')[0] ?? '';

  async function signIn(email = freshEmail()): Promise<string> {
    expect((await requestLink(email)).status).toBe(202);
    const response = await confirm(lastToken(email));
    expect(response.status).toBe(204);
    return sessionOf(response);
  }

  const redis = () => api.app.get(Redis, { strict: false });

  const me = (cookie?: string) =>
    fetch(`${api.baseUrl}/v1/me`, { headers: cookie ? { cookie } : {} });

  beforeAll(async () => {
    resend = await startFakeResend();
    api = await startApi([], {
      clock,
      env: {
        RESEND_BASE_URL: resend.url,
        RESEND_API_KEY: 're_test_fake',
        RESEND_FROM: 'playnest <sign-in@example.com>',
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

  beforeEach(() => {
    clock.current = new Date('2026-12-10T12:00:00Z');
  });

  it('answers 202 for an unknown and a known email alike, and mails a link to the confirm page', async () => {
    const known = freshEmail();
    await signIn(known);

    for (const email of [freshEmail(), known]) {
      const response = await requestLink(email);

      expect(response.status).toBe(202);
      expect(response.headers.get('cache-control')).toBe('private, no-store');
      expect(await response.text()).toBe('');
      expect(lastToken(email)).toMatch(/^[A-Za-z0-9_-]{43}$/);
    }
  });

  it('mails the link as plain text only, so no click tracking can rewrite it', async () => {
    const email = freshEmail();
    await requestLink(email);

    const sent = resend.emails.filter((mail) => mail.to.includes(email)).at(-1);
    expect(sent).toBeDefined();
    expect(sent).not.toHaveProperty('html');
  });

  it('signs in through the link: confirm sets the session cookie and /v1/me answers', async () => {
    const email = freshEmail();
    await requestLink(` ${email.toUpperCase()} `);

    const response = await confirm(lastToken(email));

    expect(response.status).toBe(204);
    expect(response.headers.get('cache-control')).toBe('private, no-store');
    const cookie = cookieOf(response);
    expect(cookie).toContain('HttpOnly');
    expect(cookie).toContain('Secure');
    expect(cookie).toContain('SameSite=Lax');
    expect(cookie).toContain('Path=/');
    expect(cookie).not.toContain('Domain');
    expect(cookie).toContain(`Max-Age=${90 * 24 * 60 * 60}`);

    const answer = await me(sessionOf(response));
    expect(answer.status).toBe(200);
    expect(answer.headers.get('cache-control')).toBe('private, no-store');
    expect(await answer.json()).toEqual({ data: { id: expect.any(String), email } });
  });

  it('stores only hashes of the session and the link token', async () => {
    const email = freshEmail();
    await requestLink(email);
    const token = lastToken(email);
    const linkKeys = await redis().keys('email-link:*');
    expect(linkKeys.some((key: string) => key.includes(token))).toBe(false);

    const session = sessionOf(await confirm(token)).split('=')[1] ?? '';
    const rows = await prisma.session.findMany({ select: { tokenHash: true } });
    expect(
      rows.every((row) => row.tokenHash !== session && /^[0-9a-f]{64}$/.test(row.tokenHash)),
    ).toBe(true);
  });

  it('answers LINK_EXPIRED for a reused token, an expired token and a made-up one', async () => {
    const email = freshEmail();
    await requestLink(email);
    const token = lastToken(email);
    expect((await confirm(token)).status).toBe(204);

    const reused = await confirm(token);
    expect(reused.status).toBe(410);
    expect(await reused.json()).toMatchObject({ error: { code: 'LINK_EXPIRED' } });

    const late = freshEmail();
    await requestLink(late);
    const lateToken = lastToken(late);
    await redis().del(linkKeyFor(lateToken));
    expect(await (await confirm(lateToken)).json()).toMatchObject({
      error: { code: 'LINK_EXPIRED' },
    });

    expect(await (await confirm('A'.repeat(43))).json()).toMatchObject({
      error: { code: 'LINK_EXPIRED' },
    });
  });

  it('keeps the link alive for 15 minutes', async () => {
    const email = freshEmail();
    await requestLink(email);
    const ttl = await redis().ttl(linkKeyFor(lastToken(email)));

    expect(ttl).toBeGreaterThan(14 * 60);
    expect(ttl).toBeLessThanOrEqual(15 * 60);
  });

  it('answers AGE_REQUIRED for a new Account without an age answer, keeping the link usable', async () => {
    const email = freshEmail();
    await requestLink(email, {});
    const token = lastToken(email);

    const refused = await confirm(token);
    expect(refused.status).toBe(403);
    expect(await refused.json()).toMatchObject({ error: { code: 'AGE_REQUIRED' } });
    expect(await confirm(token, { ageConfirmed: false })).toHaveProperty('status', 403);

    const accepted = await confirm(token, { ageConfirmed: true });
    expect(accepted.status).toBe(204);
    const user = await prisma.user.findUniqueOrThrow({ where: { email } });
    expect(user.adultConfirmedAt).toEqual(clock.now());
  });

  it('signs an existing Account in on a device with no age answer', async () => {
    const email = freshEmail();
    await signIn(email);
    await requestLink(email, {});

    expect((await confirm(lastToken(email))).status).toBe(204);
  });

  it('gives a new session token on every sign-in', async () => {
    const email = freshEmail();
    const first = await signIn(email);
    const second = await signIn(email);

    expect(first).not.toBe(second);
    expect((await me(first)).status).toBe(200);
    expect((await me(second)).status).toBe(200);
  });

  it('signs in through every link of a new email confirmed at the same time, to one Account', async () => {
    const email = freshEmail();
    const tokens: string[] = [];
    for (let link = 0; link < 3; link++) {
      expect((await requestLink(email)).status).toBe(202);
      tokens.push(lastToken(email));
    }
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
    const confirming = Promise.all(tokens.map((token) => confirm(token)));
    await expect
      .poll(
        async () =>
          (
            await prisma.$queryRaw<{ waiting: bigint }[]>`
              SELECT count(*) AS waiting FROM pg_stat_activity WHERE wait_event_type = 'Lock'`
          )[0]?.waiting,
      )
      .toBe(3n);
    release();
    await lock;

    expect((await confirming).map(({ status }) => status)).toEqual([204, 204, 204]);
    expect(await prisma.user.count({ where: { email } })).toBe(1);
  });

  it('answers NOT_SIGNED_IN without a cookie or with an unknown one', async () => {
    for (const cookie of [undefined, '__Host-session=nope', `__Host-session=${'B'.repeat(43)}`]) {
      const response = await me(cookie);
      expect(response.status).toBe(401);
      expect(await response.json()).toMatchObject({ error: { code: 'NOT_SIGNED_IN' } });
    }
  });

  it('slides the 90-day expiry at most once a day and signs out after 90 idle days', async () => {
    const cookie = await signIn();
    const expiresAt = async () =>
      (await prisma.session.findFirstOrThrow({ orderBy: { createdAt: 'desc' } })).expiresAt;
    const signedInExpiry = await expiresAt();

    clock.advance(day / 2);
    const sameDay = await me(cookie);
    expect(sameDay.status).toBe(200);
    expect(sameDay.headers.getSetCookie()).toEqual([]);
    expect(await expiresAt()).toEqual(signedInExpiry);

    clock.advance(day);
    const nextDay = await me(cookie);
    expect(nextDay.status).toBe(200);
    expect(cookieOf(nextDay)).toContain(`Max-Age=${90 * 24 * 60 * 60}`);
    expect(await expiresAt()).toEqual(new Date(clock.now().getTime() + 90 * day));

    clock.advance(89 * day);
    expect((await me(cookie)).status).toBe(200);

    clock.advance(90 * day + 1000);
    expect((await me(cookie)).status).toBe(401);
  });

  it('ends the session at once on sign-out, despite the Redis cache', async () => {
    const cookie = await signIn();
    expect((await me(cookie)).status).toBe(200);

    const response = await post('/v1/auth/sign-out', {}, { cookie, origin: webOrigin });

    expect(response.status).toBe(204);
    expect(response.headers.get('cache-control')).toBe('private, no-store');
    expect(response.headers.getSetCookie()[0]).toMatch(/^__Host-session=; .*Max-Age=0/);
    expect((await me(cookie)).status).toBe(401);
  });

  it('answers 204 to a sign-out without a session', async () => {
    expect((await post('/v1/auth/sign-out', {})).status).toBe(204);
  });

  it('refuses writes from a foreign Origin or a cross-site fetch with FORBIDDEN_ORIGIN', async () => {
    const cookie = await signIn();
    const foreignHeaders: Record<string, string>[] = [
      { origin: 'https://evil.example' },
      { 'sec-fetch-site': 'cross-site' },
      { 'sec-fetch-site': 'same-site' },
      { origin: webOrigin, 'sec-fetch-site': 'cross-site' },
    ];
    for (const headers of foreignHeaders) {
      const response = await post('/v1/auth/sign-out', {}, { cookie, ...headers });

      expect(response.status).toBe(403);
      expect(await response.json()).toMatchObject({ error: { code: 'FORBIDDEN_ORIGIN' } });
    }
    expect((await me(cookie)).status).toBe(200);
    expect(
      (
        await post(
          '/v1/auth/sign-out',
          {},
          { cookie, origin: webOrigin, 'sec-fetch-site': 'same-origin' },
        )
      ).status,
    ).toBe(204);
  });

  it('limits email links to 3 per address per 15 minutes', async () => {
    const email = freshEmail();
    for (let attempt = 0; attempt < 3; attempt += 1) {
      expect((await requestLink(email)).status).toBe(202);
    }

    const response = await requestLink(email.toUpperCase());
    expect(response.status).toBe(429);
    expect(await response.json()).toMatchObject({ error: { code: 'RATE_LIMITED' } });
  });

  it('limits email links to 10 per IP per hour', async () => {
    const ip = freshIp();
    for (let attempt = 0; attempt < 10; attempt += 1) {
      expect((await requestLink(freshEmail(), undefined, ip)).status).toBe(202);
    }

    expect((await requestLink(freshEmail(), undefined, ip)).status).toBe(429);
  });

  it('limits confirms to 10 per IP per 15 minutes', async () => {
    const ip = freshIp();
    for (let attempt = 0; attempt < 10; attempt += 1) {
      expect((await confirm('C'.repeat(43), {}, ip)).status).toBe(410);
    }

    expect((await confirm('C'.repeat(43), {}, ip)).status).toBe(429);
  });

  it('answers EMAIL_NOT_SENT when Resend fails', async () => {
    resend.failNext();

    const response = await requestLink(freshEmail());

    expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({ error: { code: 'EMAIL_NOT_SENT' } });
  });

  it('writes no email, token, cookie or IP to the logs', async () => {
    const email = freshEmail();
    const ip = freshIp();
    let token = '';
    let cookie = '';
    const lines = await captureLogs(async () => {
      resend.failNext();
      await requestLink(email, undefined, ip);
      await requestLink(email, {}, ip);
      token = lastToken(email);
      expect((await confirm(token, {}, ip)).status).toBe(403);
      cookie = sessionOf(await confirm(token, { ageConfirmed: true }, ip));
      await me(cookie);
      await post('/v1/auth/sign-out', {}, { cookie, 'x-forwarded-for': ip });
      await confirm(token, {}, ip);
    });

    const logged = JSON.stringify(lines);
    expect(lines.length).toBeGreaterThan(0);
    for (const secret of [email, token, cookie.split('=')[1] ?? '', ip, 're_test_fake']) {
      expect(logged).not.toContain(secret);
    }
  });

  it('rejects an invalid email or token with VALIDATION_FAILED', async () => {
    expect((await requestLink('not-an-email')).status).toBe(400);
    expect((await confirm('')).status).toBe(400);
  });
});
