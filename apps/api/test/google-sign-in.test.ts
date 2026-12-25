import { applyMigrations, createPrismaClient, type PrismaClient } from '@wgp/db';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { type FakeGoogle, startFakeGoogle } from '../../../infra/ci/fake-google.mjs';
import { type FakeResend, startFakeResend } from '../../../infra/ci/fake-resend.mjs';
import { captureLogs } from '@wgp/observability/testing';
import {
  type GoogleSteps,
  googleSteps,
  pairOf,
  sessionCookie,
  stateCookie,
} from './google-steps.js';
import { type StartedApi, startApi, webOrigin } from './start-api.js';

const clientId = 'fake-client-id.apps.googleusercontent.com';

describe('Google sign-in over HTTP', () => {
  let api: StartedApi;
  let prisma: PrismaClient;
  let google: FakeGoogle;
  let resend: FakeResend;
  let nextIp = 1;
  let nextEmail = 1;

  const freshIp = () => `203.0.113.${nextIp++}`;
  const freshEmail = () => `googler${nextEmail++}@example.com`;

  let steps: GoogleSteps;
  const startAtApi = (query?: string) => steps.start(query);
  const approveAtGoogle = (authorizeUrl: string, email: string, verified?: boolean) =>
    steps.approve(authorizeUrl, email, verified);
  const callback = (search: string, cookie: string, ip?: string) =>
    steps.callback(search, cookie, ip);
  const signInWithGoogle = (email: string, options?: { query?: string; verified?: boolean }) =>
    steps.signIn(email, options);

  const me = (cookie: string) => fetch(`${api.baseUrl}/v1/me`, { headers: { cookie } });

  async function signInWithEmail(email: string): Promise<string> {
    const headers = { 'content-type': 'application/json', 'x-forwarded-for': freshIp() };
    await fetch(`${api.baseUrl}/v1/auth/email-link`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ email, ageConfirmed: true }),
    });
    const link = resend.emails.at(-1)?.text.match(/https?:\S+/)?.[0] ?? '';
    const token = new URL(link).searchParams.get('token');
    const confirmed = await fetch(`${api.baseUrl}/v1/auth/email-link/confirm`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ token }),
    });
    return pairOf(confirmed, sessionCookie) ?? '';
  }

  const identitiesOf = (email: string) =>
    prisma.authIdentity.findMany({
      where: { user: { email } },
      select: { provider: true, userId: true },
      orderBy: { provider: 'asc' },
    });

  beforeAll(async () => {
    [google, resend] = await Promise.all([startFakeGoogle(), startFakeResend()]);
    api = await startApi([], {
      env: {
        ...google.env,
        GOOGLE_CLIENT_ID: clientId,
        GOOGLE_CLIENT_SECRET: 'fake-client-secret',
        RESEND_BASE_URL: resend.url,
        RESEND_API_KEY: 're_test_fake',
        RESEND_FROM: 'playnest <sign-in@example.com>',
      },
    });
    const databaseUrl = api.postgres.getConnectionUri();
    applyMigrations(databaseUrl);
    prisma = createPrismaClient(databaseUrl);
    steps = googleSteps(api.baseUrl, google.url, freshIp);
  });

  afterAll(async () => {
    await prisma?.$disconnect();
    await api?.stop();
    await Promise.all([google?.stop(), resend?.stop()]);
  });

  it('sends the browser to Google with a state kept in a 10-minute host-only cookie', async () => {
    const { response } = await startAtApi();

    expect(response.status).toBe(302);
    expect(response.headers.get('cache-control')).toBe('private, no-store');
    const location = new URL(response.headers.get('location') ?? '');
    expect(location.origin + location.pathname).toBe(google.env.GOOGLE_AUTHORIZATION_URL);
    expect(location.searchParams.get('client_id')).toBe(clientId);
    expect(location.searchParams.get('response_type')).toBe('code');
    expect(location.searchParams.get('redirect_uri')).toBe(`${webOrigin}/v1/auth/google/callback`);
    expect(location.searchParams.get('scope')?.split(' ')).toContain('email');
    const state = location.searchParams.get('state') ?? '';
    expect(state).toMatch(/^[A-Za-z0-9_-]{43}$/);

    const cookie = response.headers.getSetCookie().find((value) => stateCookie.test(value)) ?? '';
    expect(cookie).toContain('Max-Age=600');
    expect(cookie).toContain('Path=/');
    expect(cookie).toContain('HttpOnly');
    expect(cookie).toContain('Secure');
    expect(cookie).toContain('SameSite=Lax');
    expect(cookie).not.toContain('Domain');
  });

  it('creates an Account and a session for a new Google email', async () => {
    const email = freshEmail();

    const response = await signInWithGoogle(email.toUpperCase());

    expect(response.status).toBe(302);
    expect(response.headers.get('location')).toBe(`${webOrigin}/sign-in/google`);
    expect(response.headers.get('cache-control')).toBe('private, no-store');
    const session = pairOf(response, sessionCookie) ?? '';
    expect(session).toMatch(/^__Host-session=[A-Za-z0-9_-]{43}$/);
    expect(response.headers.getSetCookie()).toContainEqual(
      expect.stringMatching(/^__Host-oauth-state=; Max-Age=0; /),
    );
    expect(await (await me(session)).json()).toEqual({ data: { id: expect.any(String), email } });
    expect(await identitiesOf(email)).toEqual([{ provider: 'google', userId: expect.any(String) }]);
  });

  it('links a matching verified email to the existing Account instead of making a second one', async () => {
    const email = freshEmail();
    await signInWithEmail(email);

    const response = await signInWithGoogle(email, { query: '' });

    expect(response.headers.get('location')).toBe(`${webOrigin}/sign-in/google`);
    expect(await (await me(pairOf(response, sessionCookie) ?? '')).json()).toEqual({
      data: { id: expect.any(String), email },
    });
    const [byEmail, byGoogle] = await identitiesOf(email);
    expect([byEmail?.provider, byGoogle?.provider]).toEqual(['email', 'google']);
    expect(byGoogle?.userId).toBe(byEmail?.userId);
    expect(await prisma.user.count({ where: { email } })).toBe(1);
  });

  it('signs the same Google account into the same Account with a new session each time', async () => {
    const email = freshEmail();
    const first = pairOf(await signInWithGoogle(email), sessionCookie);

    const second = pairOf(await signInWithGoogle(email, { query: '' }), sessionCookie);

    expect(second).toBeDefined();
    expect(second).not.toBe(first);
    expect(await identitiesOf(email)).toHaveLength(1);
  });

  it('signs two devices finishing Google at the same time for a new email into one Account', async () => {
    const email = freshEmail();
    const callbacks = [];
    for (let device = 0; device < 2; device++) {
      const { response, cookie } = await startAtApi();
      const back = await approveAtGoogle(response.headers.get('location') ?? '', email);
      callbacks.push({ search: back.search, cookie });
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
    const finishing = Promise.all(callbacks.map(({ search, cookie }) => callback(search, cookie)));
    await expect
      .poll(
        async () =>
          (
            await prisma.$queryRaw<{ waiting: bigint }[]>`
              SELECT count(*) AS waiting FROM pg_stat_activity WHERE wait_event_type = 'Lock'`
          )[0]?.waiting,
      )
      .toBe(2n);
    release();
    await lock;

    const responses = await finishing;
    expect(responses.map(({ status }) => status)).toEqual([302, 302]);
    expect(responses.map((response) => response.headers.get('location'))).toEqual([
      `${webOrigin}/sign-in/google`,
      `${webOrigin}/sign-in/google`,
    ]);
    expect(await prisma.user.count({ where: { email } })).toBe(1);
    expect(await identitiesOf(email)).toHaveLength(1);
  });

  it('creates no Account without an age answer', async () => {
    const email = freshEmail();

    const response = await signInWithGoogle(email, { query: '' });

    expect(response.headers.get('location')).toBe(`${webOrigin}/sign-in/google?error=age-required`);
    expect(pairOf(response, sessionCookie)).toBeUndefined();
    expect(await prisma.user.count({ where: { email } })).toBe(0);
  });

  it('never links an unverified Google email to an Account', async () => {
    const email = freshEmail();
    await signInWithEmail(email);

    const response = await signInWithGoogle(email, { verified: false });

    expect(response.headers.get('location')).toBe(
      `${webOrigin}/sign-in/google?error=email-unverified`,
    );
    expect(pairOf(response, sessionCookie)).toBeUndefined();
    expect(await identitiesOf(email)).toEqual([{ provider: 'email', userId: expect.any(String) }]);
  });

  it('refuses a callback with a missing or wrong state', async () => {
    const email = freshEmail();
    const { response, cookie } = await startAtApi();
    const back = await approveAtGoogle(response.headers.get('location') ?? '', email);
    const withState = (state: string | null) => {
      const search = new URLSearchParams(back.search);
      if (state === null) search.delete('state');
      else search.set('state', state);
      return `?${search.toString()}`;
    };
    const otherState = new URL(
      (await startAtApi()).response.headers.get('location') ?? '',
    ).searchParams.get('state');

    const attempts = [
      callback(withState(null), cookie),
      callback(withState(otherState), cookie),
      callback(back.search, ''),
      callback(back.search, '__Host-oauth-state=made-up-state.a'),
    ];

    for (const refused of await Promise.all(attempts)) {
      expect(refused.status).toBe(302);
      expect(refused.headers.get('location')).toBe(`${webOrigin}/sign-in/google?error=refused`);
      expect(pairOf(refused, sessionCookie)).toBeUndefined();
    }
    expect(await prisma.user.count({ where: { email } })).toBe(0);
  });

  it('refuses a callback where the Player cancelled at Google', async () => {
    const response = await callback('?error=access_denied&state=x', '');

    expect(response.headers.get('location')).toBe(`${webOrigin}/sign-in/google?error=refused`);
    expect(pairOf(response, sessionCookie)).toBeUndefined();
  });

  it('writes no email, Google code, state, cookie or IP to the logs', async () => {
    const email = freshEmail();
    const ip = freshIp();
    const { response, cookie } = await startAtApi();
    const back = await approveAtGoogle(response.headers.get('location') ?? '', email);
    let session = '';
    const lines = await captureLogs(async () => {
      session = pairOf(await callback(back.search, cookie, ip), sessionCookie) ?? '';
      const replayed = await callback(back.search, cookie, ip);
      expect(replayed.headers.get('location')).toBe(`${webOrigin}/sign-in/google?error=refused`);
    });

    const logged = JSON.stringify(lines);
    expect(lines.length).toBeGreaterThan(0);
    const secrets = [
      email,
      ip,
      back.searchParams.get('code') ?? '',
      back.searchParams.get('state') ?? '',
      cookie.split('=')[1] ?? '',
      session.split('=')[1] ?? '',
      'fake-client-secret',
    ];
    for (const secret of secrets) {
      expect(secret).not.toBe('');
      expect(logged).not.toContain(secret);
    }
  });

  it('limits the callback to 20 per IP per 15 minutes', async () => {
    const ip = freshIp();
    for (let attempt = 0; attempt < 20; attempt += 1) {
      const response = await callback('?code=x&state=y', '', ip);
      expect(response.headers.get('location')).toBe(`${webOrigin}/sign-in/google?error=refused`);
    }

    const limited = await callback('?code=x&state=y', '', ip);

    expect(limited.status).toBe(302);
    expect(limited.headers.get('location')).toBe(`${webOrigin}/sign-in/google?error=rate-limited`);
  });
});
