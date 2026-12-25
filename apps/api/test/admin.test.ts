import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import {
  applyMigrations,
  createPrismaClient,
  type Game,
  HiddenReason,
  type PrismaClient,
} from '@wgp/db';
import { syncFeed } from '@wgp/worker/feed-sync';
import { PLAYGAMA, playgamaAdapter } from '@wgp/worker/playgama-source';
import playgamaSample from '@wgp/worker/playgama-sample' with { type: 'json' };
import { Redis } from 'ioredis';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { type FakeGoogle, startFakeGoogle } from '../../../infra/ci/fake-google.mjs';
import { type FakeResend, startFakeResend } from '../../../infra/ci/fake-resend.mjs';
import { runAdminCommand } from '../src/admin-command.js';
import { base32Decode, totpCode, totpStep } from '../src/modules/admin/totp.js';
import { sha256 } from '../src/modules/auth/secret-token.js';
import { captureLogs } from '@wgp/observability/testing';
import { type GoogleSteps, googleSteps, pairOf, sessionCookie } from './google-steps.js';
import { signInByEmail } from './sign-in.js';
import { type StartedApi, startApi, testEnv } from './start-api.js';
import { TestClock } from './test-clock.js';

const hour = 60 * 60 * 1000;
const stepMs = 30_000;
const adminTotpKey = randomBytes(32).toString('base64');

interface Envelope<T> {
  data: T;
}
interface ErrorBody {
  error: { code: string };
}
interface Setup {
  key: string;
  uri: string;
}
interface AdminGame {
  slug: string;
  title: string;
  status: string;
  hiddenReason: string | null;
  featured: boolean;
  swipeFeedSuggested?: boolean;
  swipeFeedApproved?: boolean | null;
  swipeFeedTurnedDownReason?: string | null;
  needsCheck?: boolean;
  updatedAt: string;
}
interface GameText {
  description: string | null;
  howToPlay: string | null;
}
interface AdminGameText extends GameText {
  descriptionOverride: string | null;
  howToPlayOverride: string | null;
}

describe('Admin contract', () => {
  it('lists every database Hidden reason in the OpenAPI HiddenReason enum', () => {
    const contract = JSON.parse(
      readFileSync(new URL('../../../packages/api-contract/openapi.json', import.meta.url), 'utf8'),
    ) as { components: { schemas: { HiddenReason?: { enum?: string[] } } } };
    expect(contract.components.schemas.HiddenReason?.enum).toEqual(Object.values(HiddenReason));
  });
});

describe('Admin API over HTTP', () => {
  let api: StartedApi;
  let prisma: PrismaClient;
  let redis: Redis;
  let resend: FakeResend;
  let google: FakeGoogle;
  let googleSignIn: GoogleSteps;
  const clock = new TestClock();
  let nextIp = 1;
  let nextEmail = 1;

  function call(
    method: string,
    path: string,
    cookie?: string,
    body?: unknown,
    headers: Record<string, string> = {},
  ) {
    return fetch(`${api.baseUrl}${path}`, {
      method,
      headers: {
        'x-forwarded-for': `198.51.100.${nextIp++ % 250}`,
        ...(body === undefined ? {} : { 'content-type': 'application/json' }),
        ...(cookie ? { cookie } : {}),
        ...headers,
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  }

  const errorCode = async (response: Response) => ((await response.json()) as ErrorBody).error.code;

  async function player(): Promise<{ cookie: string; email: string }> {
    const email = `admin${nextEmail++}@example.com`;
    return { cookie: await signInByEmail(call, resend, email), email };
  }

  async function admin(): Promise<{ cookie: string; email: string }> {
    const account = await player();
    await prisma.user.update({ where: { email: account.email }, data: { role: 'admin' } });
    return account;
  }

  async function setUp(cookie: string): Promise<Buffer> {
    const response = await call('POST', '/v1/admin/second-factor/setup', cookie);
    expect(response.status).toBe(200);
    const { data } = (await response.json()) as Envelope<Setup>;
    return base32Decode(data.key);
  }

  const codeAt = (secret: Buffer, offsetSteps = 0) =>
    totpCode(secret, totpStep(clock.now()) + offsetSteps);

  const enable = (cookie: string, code: string) =>
    call('POST', '/v1/admin/second-factor/enable', cookie, { code });
  const verify = (cookie: string, code: string) =>
    call('POST', '/v1/admin/second-factor/verify', cookie, { code });

  async function enrolledAdmin(): Promise<{ cookie: string; email: string; secret: Buffer }> {
    const account = await admin();
    const secret = await setUp(account.cookie);
    expect((await enable(account.cookie, codeAt(secret))).status).toBe(200);
    clock.advance(stepMs);
    return { ...account, secret };
  }

  async function secondFactorState(cookie: string): Promise<string> {
    const response = await call('GET', '/v1/admin/me', cookie);
    expect(response.status).toBe(200);
    return ((await response.json()) as Envelope<{ secondFactor: string }>).data.secondFactor;
  }

  async function purgedSlugs(): Promise<string[][]> {
    const ids = (await redis.lrange('bull:cache-purge:wait', 0, -1)).reverse();
    const payloads = await Promise.all(
      ids.map((id) => redis.hget(`bull:cache-purge:${id}`, 'data')),
    );
    return payloads.map((data) => (JSON.parse(data ?? '{}') as { gameSlugs: string[] }).gameSlugs);
  }

  async function queuedHealthChecks(): Promise<unknown[]> {
    const ids = (await redis.lrange('bull:health-check:wait', 0, -1)).reverse();
    const payloads = await Promise.all(
      ids.map((id) => redis.hget(`bull:health-check:${id}`, 'data')),
    );
    return payloads.map((data): unknown => JSON.parse(data ?? '{}'));
  }

  async function adminGame(cookie: string, slug: string): Promise<AdminGame> {
    const response = await call('GET', `/v1/admin/games/${slug}`, cookie);
    expect(response.status).toBe(200);
    return ((await response.json()) as Envelope<AdminGame>).data;
  }

  const actionsFor = (slug: string) =>
    prisma.adminAction.findMany({ where: { game: { slug } }, orderBy: { id: 'asc' } });

  async function command(...args: string[]): Promise<{ code: number; logs: string }> {
    let code = -1;
    const env = testEnv(api.postgres.getConnectionUri(), api.redis.getConnectionUrl());
    const logs = await captureLogs(async () => {
      code = await runAdminCommand(args, env);
    });
    return { code, logs: JSON.stringify(logs) };
  }

  beforeAll(async () => {
    [resend, google] = await Promise.all([startFakeResend(), startFakeGoogle()]);
    api = await startApi([], {
      env: {
        ...google.env,
        GOOGLE_CLIENT_ID: 'fake-client-id.apps.googleusercontent.com',
        GOOGLE_CLIENT_SECRET: 'fake-client-secret',
        RESEND_BASE_URL: resend.url,
        RESEND_API_KEY: 're_test_fake',
        RESEND_FROM: 'playnest <sign-in@example.com>',
        ADMIN_TOTP_KEY: adminTotpKey,
      },
      clock,
    });
    const databaseUrl = api.postgres.getConnectionUri();
    applyMigrations(databaseUrl);
    prisma = createPrismaClient(databaseUrl);
    redis = new Redis(api.redis.getConnectionUrl());
    googleSignIn = googleSteps(api.baseUrl, google.url, () => `198.51.100.${nextIp++ % 250}`);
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
    await Promise.all([resend?.stop(), google?.stop()]);
  });

  describe('the guard', () => {
    it('answers 401 to a Guest', async () => {
      const response = await call('GET', '/v1/admin/games');
      expect(response.status).toBe(401);
      expect(await errorCode(response)).toBe('NOT_SIGNED_IN');
      expect(response.headers.get('cache-control')).toMatch(/no-store/);
    });

    it('answers 404 to a signed-in Player', async () => {
      const { cookie } = await player();
      for (const path of ['/v1/admin/me', '/v1/admin/games']) {
        const response = await call('GET', path, cookie);
        expect(response.status).toBe(404);
        expect(await errorCode(response)).toBe('NOT_FOUND');
      }
      expect((await call('POST', '/v1/admin/second-factor/setup', cookie)).status).toBe(404);
    });

    it('answers a Guest and a Player before checking the query or body, so neither learns the admin fields', async () => {
      const { cookie } = await player();
      const malformed: [string, string, unknown?][] = [
        ['GET', '/v1/admin/games?limit=abc'],
        ['GET', '/v1/admin/analytics/daily?days=5'],
        ['GET', '/v1/admin/chat-reports/not-a-uuid'],
        ['POST', '/v1/admin/second-factor/verify', { code: 'x' }],
        ['PUT', '/v1/admin/games/golf-orbit/text', { description: 5 }],
      ];
      for (const [method, path, body] of malformed) {
        const guest = await call(method, path, undefined, body);
        expect([path, guest.status, await errorCode(guest)]).toEqual([path, 401, 'NOT_SIGNED_IN']);
        const signedIn = await call(method, path, cookie, body);
        expect([path, signedIn.status, await errorCode(signedIn)]).toEqual([
          path,
          404,
          'NOT_FOUND',
        ]);
      }
    });

    it('asks an admin without two-factor to set it up', async () => {
      const { cookie } = await admin();
      const response = await call('GET', '/v1/admin/games', cookie);
      expect(response.status).toBe(403);
      expect(await errorCode(response)).toBe('SECOND_FACTOR_SETUP_REQUIRED');
      expect(await secondFactorState(cookie)).toBe('setup-required');
      const verifying = await verify(cookie, '000000');
      expect(await errorCode(verifying)).toBe('SECOND_FACTOR_SETUP_REQUIRED');
    });

    it('asks an enrolled admin for a code on a new session, and again after 12 hours', async () => {
      const { email, secret } = await enrolledAdmin();
      const cookie = await signInByEmail(call, resend, email);
      const refused = await call('GET', '/v1/admin/games', cookie);
      expect(refused.status).toBe(403);
      expect(await errorCode(refused)).toBe('SECOND_FACTOR_REQUIRED');
      expect(await secondFactorState(cookie)).toBe('required');
      expect((await call('POST', '/v1/admin/second-factor/setup', cookie)).status).toBe(403);

      expect((await verify(cookie, codeAt(secret))).status).toBe(200);
      expect((await call('GET', '/v1/admin/games', cookie)).status).toBe(200);
      expect(await secondFactorState(cookie)).toBe('verified');

      clock.advance(12 * hour - 1000);
      expect((await call('GET', '/v1/admin/games', cookie)).status).toBe(200);
      clock.advance(2000);
      const expired = await call('GET', '/v1/admin/games', cookie);
      expect(await errorCode(expired)).toBe('SECOND_FACTOR_REQUIRED');
    });

    it('sends private, no-store on every admin answer', async () => {
      const { cookie } = await enrolledAdmin();
      for (const path of ['/v1/admin/me', '/v1/admin/games', '/v1/admin/games/golf-orbit']) {
        const response = await call('GET', path, cookie);
        expect(response.status).toBe(200);
        expect(response.headers.get('cache-control')).toBe('private, no-store');
      }
    });
  });

  describe('two-factor set-up and codes', () => {
    it('returns a key and an authenticator link labelled admin, never the email', async () => {
      const { cookie, email } = await admin();
      const response = await call('POST', '/v1/admin/second-factor/setup', cookie);
      expect(response.headers.get('cache-control')).toBe('private, no-store');
      const { data } = (await response.json()) as Envelope<Setup>;
      expect(data.key).toMatch(/^[A-Z2-7]{32}$/);
      expect(base32Decode(data.key)).toHaveLength(20);
      const uri = new URL(data.uri);
      expect(uri.protocol).toBe('otpauth:');
      expect(data.uri).toMatch(/^otpauth:\/\/totp\/[^:/]+:admin\?/);
      expect(uri.searchParams.get('secret')).toBe(data.key);
      expect(uri.searchParams.get('issuer')).toBeTruthy();
      expect(data.uri).not.toContain(email.split('@')[0]);
    });

    it('enables two-factor with a code from the returned key and logs it', async () => {
      const { cookie, email } = await admin();
      const secret = await setUp(cookie);
      const enabled = await enable(cookie, codeAt(secret));
      expect(enabled.status).toBe(200);
      expect(((await enabled.json()) as Envelope<{ secondFactor: string }>).data).toEqual({
        secondFactor: 'verified',
      });
      expect((await call('GET', '/v1/admin/games', cookie)).status).toBe(200);
      const actions = await prisma.adminAction.findMany({ where: { user: { email } } });
      expect(actions.map(({ action, gameId }) => [action, gameId])).toEqual([
        ['secondFactorEnabled', null],
      ]);
    });

    it('replaces a pending key when set-up runs again', async () => {
      const { cookie } = await admin();
      const first = await setUp(cookie);
      const second = await setUp(cookie);
      expect(await errorCode(await enable(cookie, codeAt(first)))).toBe('SECOND_FACTOR_INVALID');
      expect((await enable(cookie, codeAt(second))).status).toBe(200);
    });

    it('answers SECOND_FACTOR_INVALID to a wrong code', async () => {
      const { cookie } = await admin();
      const secret = await setUp(cookie);
      const wrong = String((Number(codeAt(secret)) + 1) % 1_000_000).padStart(6, '0');
      const response = await enable(cookie, wrong);
      expect(response.status).toBe(400);
      expect(await errorCode(response)).toBe('SECOND_FACTOR_INVALID');
      expect(await errorCode(await enable(cookie, 'abcdef'))).toBe('VALIDATION_FAILED');
    });

    it('refuses a code that was already used', async () => {
      const account = await admin();
      const secret = await setUp(account.cookie);
      const code = codeAt(secret);
      expect((await enable(account.cookie, code)).status).toBe(200);
      const cookie = await signInByEmail(call, resend, account.email);
      expect(await errorCode(await verify(cookie, code))).toBe('SECOND_FACTOR_INVALID');
    });

    it('accepts a code one step old or ahead, and refuses two steps', async () => {
      const { email, secret } = await enrolledAdmin();
      clock.advance(5 * stepMs);
      const cookie = await signInByEmail(call, resend, email);
      expect(await errorCode(await verify(cookie, codeAt(secret, -2)))).toBe(
        'SECOND_FACTOR_INVALID',
      );
      expect(await errorCode(await verify(cookie, codeAt(secret, 2)))).toBe(
        'SECOND_FACTOR_INVALID',
      );
      expect((await verify(cookie, codeAt(secret, -1))).status).toBe(200);
      expect((await verify(cookie, codeAt(secret, 1))).status).toBe(200);
    });

    it('answers 429 to the sixth attempt in 15 minutes', async () => {
      const { cookie } = await admin();
      const secret = await setUp(cookie);
      for (let attempt = 0; attempt < 5; attempt++) {
        expect((await enable(cookie, '000000')).status).toBe(400);
      }
      const sixth = await enable(cookie, codeAt(secret));
      expect(sixth.status).toBe(429);
      expect(await errorCode(sixth)).toBe('RATE_LIMITED');
    });

    it('ends the check on sign-out', async () => {
      const { cookie, email } = await enrolledAdmin();
      expect((await call('POST', '/v1/auth/sign-out', cookie)).status).toBe(204);
      expect((await call('GET', '/v1/admin/games', cookie)).status).toBe(401);
      const again = await signInByEmail(call, resend, email);
      expect(await errorCode(await call('GET', '/v1/admin/games', again))).toBe(
        'SECOND_FACTOR_REQUIRED',
      );
    });

    it('stores the secret encrypted, never as the plain key', async () => {
      const { cookie, email } = await admin();
      const secret = await setUp(cookie);
      const { secretCiphertext } = await prisma.adminSecondFactor.findFirstOrThrow({
        where: { user: { email } },
      });
      const stored = Buffer.from(secretCiphertext);
      expect(stored.includes(secret)).toBe(false);
      expect(stored.toString('latin1')).not.toContain(
        (await import('../src/modules/admin/totp.js')).base32Encode(secret),
      );
    });
  });

  describe('Games', () => {
    it('lists every Game with search and a status filter', async () => {
      const { cookie } = await enrolledAdmin();
      await prisma.game.update({
        where: { slug: 'sudoku-online' },
        data: { status: 'broken' },
      });
      const all = await call('GET', '/v1/admin/games?limit=100', cookie);
      const games = ((await all.json()) as Envelope<AdminGame[]>).data;
      expect(games.map(({ slug }) => slug)).toContain('sudoku-online');
      const broken = await call('GET', '/v1/admin/games?status=broken', cookie);
      expect(((await broken.json()) as Envelope<AdminGame[]>).data.map(({ slug }) => slug)).toEqual(
        ['sudoku-online'],
      );
      const found = await call('GET', '/v1/admin/games?q=GOLF-orb', cookie);
      expect(((await found.json()) as Envelope<AdminGame[]>).data.map(({ slug }) => slug)).toEqual([
        'golf-orbit',
      ]);
      for (const wildcard of ['%25', '_', '%5C']) {
        const literal = await call('GET', `/v1/admin/games?q=${wildcard}`, cookie);
        expect(((await literal.json()) as Envelope<AdminGame[]>).data).toEqual([]);
      }
      await prisma.game.update({
        where: { slug: 'tile-valley' },
        data: { title: '100% Tile_Valley' },
      });
      const exact = await call('GET', '/v1/admin/games?q=0%25%20tile_v', cookie);
      expect(((await exact.json()) as Envelope<AdminGame[]>).data.map(({ slug }) => slug)).toEqual([
        'tile-valley',
      ]);
      await prisma.game.update({ where: { slug: 'tile-valley' }, data: { title: 'Tile Valley' } });
      const paged = await call('GET', '/v1/admin/games?limit=2', cookie);
      const page = (await paged.json()) as Envelope<AdminGame[]> & {
        meta: { nextCursor: string };
      };
      expect(page.data).toHaveLength(2);
      const next = await call(
        'GET',
        `/v1/admin/games?limit=2&cursor=${page.meta.nextCursor}`,
        cookie,
      );
      const nextSlugs = ((await next.json()) as Envelope<AdminGame[]>).data.map(({ slug }) => slug);
      expect(nextSlugs).toHaveLength(2);
      expect(nextSlugs).not.toContain(page.data[0]?.slug);
      await prisma.game.update({
        where: { slug: 'sudoku-online' },
        data: { status: 'active' },
      });
    });

    it('reads one Game, and answers GAME_NOT_FOUND to an unknown slug', async () => {
      const { cookie } = await enrolledAdmin();
      const response = await call('GET', '/v1/admin/games/golf-orbit', cookie);
      const { data } = (await response.json()) as Envelope<AdminGame & { publicUrl: string }>;
      expect(data).toMatchObject({ slug: 'golf-orbit', status: 'active', hiddenReason: null });
      expect(data.publicUrl).toBe('http://localhost:3000/game/golf-orbit');
      const missing = await call('GET', '/v1/admin/games/no-such-game', cookie);
      expect(missing.status).toBe(404);
      expect(await errorCode(missing)).toBe('GAME_NOT_FOUND');
    });

    it('hides and shows a Game once, logging and purging each change', async () => {
      const { cookie } = await enrolledAdmin();
      const slug = 'golf-orbit';
      await prisma.game.update({ where: { slug }, data: { featured: true } });
      const jobsBefore = (await purgedSlugs()).length;

      const hidden = await call('POST', `/v1/admin/games/${slug}/hide`, cookie);
      expect(hidden.status).toBe(200);
      expect(hidden.headers.get('cache-control')).toBe('private, no-store');
      expect(((await hidden.json()) as Envelope<AdminGame>).data).toMatchObject({
        status: 'hidden',
        hiddenReason: 'manual',
        featured: false,
      });
      expect(await prisma.game.findUniqueOrThrow({ where: { slug } })).toMatchObject({
        status: 'hidden',
        hiddenReason: 'manual',
        featured: false,
      });
      expect((await actionsFor(slug)).map(({ action }) => action)).toEqual(['hide']);
      expect((await purgedSlugs()).slice(jobsBefore)).toEqual([[slug]]);
      expect((await call('GET', `/v1/games/${slug}`)).status).toBe(404);
      const listed = (await (await call('GET', '/v1/games?limit=100')).json()) as Envelope<
        { slug: string }[]
      >;
      expect(listed.data.map((game) => game.slug)).not.toContain(slug);
      const searched = (await (await call('GET', '/v1/search?q=golf')).json()) as Envelope<
        { slug: string }[]
      >;
      expect(searched.data.map((game) => game.slug)).not.toContain(slug);

      expect((await call('POST', `/v1/admin/games/${slug}/hide`, cookie)).status).toBe(200);
      expect(await actionsFor(slug)).toHaveLength(1);
      expect((await purgedSlugs()).slice(jobsBefore)).toEqual([[slug]]);

      const shown = await call('POST', `/v1/admin/games/${slug}/show`, cookie);
      expect(((await shown.json()) as Envelope<AdminGame>).data).toMatchObject({
        status: 'active',
        hiddenReason: null,
      });
      expect((await actionsFor(slug)).map(({ action }) => action)).toEqual(['hide', 'show']);
      expect((await purgedSlugs()).slice(jobsBefore)).toEqual([[slug], [slug]]);
      expect((await call('GET', `/v1/games/${slug}`)).status).toBe(200);

      expect((await call('POST', `/v1/admin/games/${slug}/show`, cookie)).status).toBe(200);
      expect(await actionsFor(slug)).toHaveLength(2);
      expect((await purgedSlugs()).slice(jobsBefore)).toHaveLength(2);
    });

    it('keeps a committed change when queueing its purge fails, logging the requestId', async () => {
      const { cookie } = await enrolledAdmin();
      const slug = 'tile-valley';
      const actionsBefore = (await actionsFor(slug)).length;
      const jobsBefore = (await purgedSlugs()).length;
      let response = new Response();

      await redis.config('SET', 'maxmemory', '1');
      const lines = await captureLogs(async () => {
        response = await call('POST', `/v1/admin/games/${slug}/hide`, cookie, undefined, {
          'x-request-id': 'purge-fails-141',
        });
      }).finally(() => redis.config('SET', 'maxmemory', '0'));

      expect(response.status).toBe(200);
      expect(((await response.json()) as Envelope<AdminGame>).data).toMatchObject({
        slug,
        status: 'hidden',
      });
      expect(await prisma.game.findUniqueOrThrow({ where: { slug } })).toMatchObject({
        status: 'hidden',
      });
      expect((await actionsFor(slug)).slice(actionsBefore).map(({ action }) => action)).toEqual([
        'hide',
      ]);
      expect((await purgedSlugs()).slice(jobsBefore)).toHaveLength(0);
      expect(lines).toContainEqual(
        expect.objectContaining({ event: 'cache-purge-failed', requestId: 'purge-fails-141' }),
      );

      expect((await call('POST', `/v1/admin/games/${slug}/show`, cookie)).status).toBe(200);
      expect((await purgedSlugs()).slice(jobsBefore)).toEqual([[slug]]);
    });

    it.each([
      ['hidden', 'brand'],
      ['broken', null],
    ] as const)('answers GAME_STATUS_LOCKED to showing a %s Game', async (status, hiddenReason) => {
      const { cookie } = await enrolledAdmin();
      const slug = 'sudoku-online';
      await prisma.game.update({ where: { slug }, data: { status, hiddenReason } });
      const response = await call('POST', `/v1/admin/games/${slug}/show`, cookie);
      expect(response.status).toBe(409);
      expect(await errorCode(response)).toBe('GAME_STATUS_LOCKED');
      expect(await prisma.game.findUniqueOrThrow({ where: { slug } })).toMatchObject({
        status,
        hiddenReason,
      });
      await prisma.game.update({ where: { slug }, data: { status: 'active', hiddenReason: null } });
    });

    it('puts a broken Game hidden and shown again back to broken, for the health check', async () => {
      const { cookie } = await enrolledAdmin();
      const slug = 'solitaire-the-collection';
      await prisma.game.update({ where: { slug }, data: { status: 'broken', hiddenReason: null } });

      expect((await call('POST', `/v1/admin/games/${slug}/hide`, cookie)).status).toBe(200);
      const shown = await call('POST', `/v1/admin/games/${slug}/show`, cookie);

      expect(shown.status).toBe(200);
      expect(((await shown.json()) as Envelope<AdminGame>).data).toMatchObject({
        status: 'broken',
        hiddenReason: null,
      });
      expect(await prisma.game.findUniqueOrThrow({ where: { slug } })).toMatchObject({
        status: 'broken',
        hiddenReason: null,
      });
      await prisma.game.update({ where: { slug }, data: { status: 'active', hiddenReason: null } });
    });

    it('lists a returned broken Game as needing a check, and showing it queues the health check', async () => {
      const { cookie } = await enrolledAdmin();
      const slug = 'solitaire-the-collection';
      const setGame = (hiddenWhileBroken: boolean, status: 'active' | 'broken') =>
        prisma.game.update({
          where: { slug },
          data: { status, hiddenReason: null, hiddenWhileBroken },
        });
      const waiting = async () =>
        (
          (await (await call('GET', '/v1/admin/games?needsCheck=true', cookie)).json()) as Envelope<
            AdminGame[]
          >
        ).data.map((game) => game.slug);
      await setGame(false, 'broken');
      expect(await waiting()).toEqual([]);
      expect(await adminGame(cookie, slug)).toMatchObject({ needsCheck: false });

      await setGame(true, 'broken');
      expect(await waiting()).toEqual([slug]);
      expect(await adminGame(cookie, slug)).toMatchObject({ status: 'broken', needsCheck: true });
      expect((await call('GET', `/v1/games/${slug}`)).status).toBe(404);
      const checksBefore = (await queuedHealthChecks()).length;

      const shown = await call('POST', `/v1/admin/games/${slug}/show`, cookie);

      expect(shown.status).toBe(200);
      expect(((await shown.json()) as Envelope<AdminGame>).data).toMatchObject({
        status: 'broken',
        needsCheck: false,
      });
      expect((await queuedHealthChecks()).slice(checksBefore)).toEqual([
        { version: 1, feedName: 'Playgama' },
      ]);
      expect((await actionsFor(slug)).at(-1)?.action).toBe('show');
      expect(await waiting()).toEqual([]);
      const again = await call('POST', `/v1/admin/games/${slug}/show`, cookie);
      expect(again.status).toBe(409);
      expect(await errorCode(again)).toBe('GAME_STATUS_LOCKED');
      await setGame(false, 'active');
    });

    it('answers GAME_STATUS_LOCKED to hiding a Game a Feed sync filter hides', async () => {
      const { cookie } = await enrolledAdmin();
      const slug = 'sudoku-online';
      await prisma.game.update({
        where: { slug },
        data: { status: 'hidden', hiddenReason: 'brand' },
      });

      const response = await call('POST', `/v1/admin/games/${slug}/hide`, cookie);

      expect(response.status).toBe(409);
      expect(await errorCode(response)).toBe('GAME_STATUS_LOCKED');
      expect(await prisma.game.findUniqueOrThrow({ where: { slug } })).toMatchObject({
        status: 'hidden',
        hiddenReason: 'brand',
      });
      await prisma.game.update({ where: { slug }, data: { status: 'active', hiddenReason: null } });
    });

    it('features and unfeatures a Game once, logging and purging each change', async () => {
      const { cookie } = await enrolledAdmin();
      const slug = 'sudoku-online';
      const jobsBefore = (await purgedSlugs()).length;
      const featuredSlugs = async () =>
        (
          (await (await call('GET', '/v1/admin/games?featured=true', cookie)).json()) as Envelope<
            AdminGame[]
          >
        ).data.map((game) => game.slug);
      const alreadyFeatured = await featuredSlugs();

      const featured = await call('POST', `/v1/admin/games/${slug}/feature`, cookie);
      expect(featured.status).toBe(200);
      expect(featured.headers.get('cache-control')).toBe('private, no-store');
      expect(((await featured.json()) as Envelope<AdminGame>).data).toMatchObject({
        slug,
        featured: true,
      });
      expect((await prisma.game.findUniqueOrThrow({ where: { slug } })).featured).toBe(true);
      expect((await actionsFor(slug)).map(({ action }) => action)).toEqual(['feature']);
      expect((await purgedSlugs()).slice(jobsBefore)).toEqual([[slug]]);
      expect(new Set(await featuredSlugs())).toEqual(new Set([...alreadyFeatured, slug]));

      expect((await call('POST', `/v1/admin/games/${slug}/feature`, cookie)).status).toBe(200);
      expect(await actionsFor(slug)).toHaveLength(1);
      expect((await purgedSlugs()).slice(jobsBefore)).toHaveLength(1);

      const unfeatured = await call('POST', `/v1/admin/games/${slug}/unfeature`, cookie);
      expect(unfeatured.status).toBe(200);
      expect(((await unfeatured.json()) as Envelope<AdminGame>).data.featured).toBe(false);
      expect((await prisma.game.findUniqueOrThrow({ where: { slug } })).featured).toBe(false);
      expect((await actionsFor(slug)).map(({ action }) => action)).toEqual([
        'feature',
        'unfeature',
      ]);
      expect((await purgedSlugs()).slice(jobsBefore)).toEqual([[slug], [slug]]);
      expect(await featuredSlugs()).not.toContain(slug);

      expect((await call('POST', `/v1/admin/games/${slug}/unfeature`, cookie)).status).toBe(200);
      expect(await actionsFor(slug)).toHaveLength(2);
      expect((await purgedSlugs()).slice(jobsBefore)).toHaveLength(2);
    });

    it('lists only Featured Games with featured=true, and only others with featured=false', async () => {
      const { cookie } = await enrolledAdmin();
      const featuredBefore = await prisma.game.findMany({
        where: { featured: true },
        select: { slug: true },
      });
      await prisma.game.updateMany({ data: { featured: false } });
      await prisma.game.update({ where: { slug: 'golf-orbit' }, data: { featured: true } });
      const slugsFor = async (featured: boolean) =>
        (
          (await (
            await call('GET', `/v1/admin/games?limit=100&featured=${featured}`, cookie)
          ).json()) as Envelope<AdminGame[]>
        ).data.map((game) => game.slug);
      expect(await slugsFor(true)).toEqual(['golf-orbit']);
      const others = await slugsFor(false);
      expect(others).not.toContain('golf-orbit');
      expect(others.length).toBeGreaterThan(0);
      const invalid = await call('GET', '/v1/admin/games?featured=maybe', cookie);
      expect(invalid.status).toBe(400);
      await prisma.game.updateMany({ data: { featured: false } });
      await prisma.game.updateMany({
        where: { slug: { in: featuredBefore.map(({ slug }) => slug) } },
        data: { featured: true },
      });
    });

    it.each([
      ['hidden', 'brand'],
      ['hidden', 'manual'],
      ['broken', null],
    ] as const)(
      'answers GAME_STATUS_LOCKED to featuring a %s (%s) Game',
      async (status, hiddenReason) => {
        const { cookie } = await enrolledAdmin();
        const slug = 'sudoku-online';
        await prisma.game.update({
          where: { slug },
          data: { status, hiddenReason, featured: false },
        });
        const jobsBefore = (await purgedSlugs()).length;
        const actionsBefore = (await actionsFor(slug)).length;
        const response = await call('POST', `/v1/admin/games/${slug}/feature`, cookie);
        expect(response.status).toBe(409);
        expect(await errorCode(response)).toBe('GAME_STATUS_LOCKED');
        expect((await prisma.game.findUniqueOrThrow({ where: { slug } })).featured).toBe(false);
        expect(await actionsFor(slug)).toHaveLength(actionsBefore);
        expect((await purgedSlugs()).slice(jobsBefore)).toHaveLength(0);
        await prisma.game.update({
          where: { slug },
          data: { status: 'active', hiddenReason: null },
        });
      },
    );

    it('answers GAME_NOT_FOUND to featuring an unknown Game', async () => {
      const { cookie } = await enrolledAdmin();
      const response = await call('POST', '/v1/admin/games/no-such-game/feature', cookie);
      expect(response.status).toBe(404);
      expect(await errorCode(response)).toBe('GAME_NOT_FOUND');
    });

    it("shows our own text in place of the Feed's, and clearing brings the Feed's back", async () => {
      const { cookie } = await enrolledAdmin();
      const slug = 'master-chess';
      const publicGame = async () =>
        ((await (await call('GET', `/v1/games/${slug}`)).json()) as Envelope<GameText>).data;
      const feedText = await publicGame();
      expect(feedText.description).toBeTruthy();
      const purgesOf = async () =>
        (await purgedSlugs()).filter((slugs) => slugs.includes(slug)).length;
      const putText = async (text: GameText) =>
        call('PUT', `/v1/admin/games/${slug}/text`, cookie, {
          ...text,
          updatedAt: (await adminGame(cookie, slug)).updatedAt,
        });

      const saved = await putText({ description: '  Our words\nline two  ', howToPlay: null });
      expect(saved.status).toBe(200);
      expect(saved.headers.get('cache-control')).toBe('private, no-store');
      expect(((await saved.json()) as Envelope<AdminGameText>).data).toMatchObject({
        description: feedText.description,
        howToPlay: feedText.howToPlay,
        descriptionOverride: 'Our words\nline two',
        howToPlayOverride: null,
      });
      expect(await publicGame()).toMatchObject({
        description: 'Our words\nline two',
        howToPlay: feedText.howToPlay,
      });
      expect((await actionsFor(slug)).map(({ action }) => action)).toEqual(['editText']);
      expect(await purgesOf()).toBe(1);

      expect((await putText({ description: 'Our words\nline two', howToPlay: '' })).status).toBe(
        200,
      );
      expect(await actionsFor(slug)).toHaveLength(1);
      expect(await purgesOf()).toBe(1);

      const search = (await (await call('GET', '/v1/search?q=our%20words')).json()) as Envelope<
        { slug: string }[]
      >;
      expect(search.data.map((game) => game.slug)).not.toContain(slug);

      const cleared = await putText({ description: null, howToPlay: '   ' });
      expect(((await cleared.json()) as Envelope<AdminGameText>).data).toMatchObject({
        descriptionOverride: null,
        howToPlayOverride: null,
      });
      expect(await publicGame()).toMatchObject({
        description: feedText.description,
        howToPlay: feedText.howToPlay,
      });
      expect((await actionsFor(slug)).map(({ action }) => action)).toEqual([
        'editText',
        'clearText',
      ]);
      expect(await purgesOf()).toBe(2);
    });

    it('answers GAME_CHANGED to text written over a Game another admin saved since, and keeps theirs', async () => {
      const [mine, theirs] = [await enrolledAdmin(), await enrolledAdmin()];
      const slug = 'sudoku-online';
      const { updatedAt } = await adminGame(mine.cookie, slug);
      const putText = (cookie: string, description: string | null, seen: string) =>
        call('PUT', `/v1/admin/games/${slug}/text`, cookie, {
          description,
          howToPlay: null,
          updatedAt: seen,
        });
      expect((await putText(theirs.cookie, 'Their words', updatedAt)).status).toBe(200);

      const late = await putText(mine.cookie, 'My words', updatedAt);

      expect(late.status).toBe(409);
      expect(await errorCode(late)).toBe('GAME_CHANGED');
      const now = await adminGame(mine.cookie, slug);
      expect(now).toMatchObject({ descriptionOverride: 'Their words' });
      expect((await actionsFor(slug)).filter(({ action }) => action === 'editText')).toHaveLength(
        1,
      );

      expect((await putText(mine.cookie, 'My words', now.updatedAt)).status).toBe(200);
      await prisma.game.update({ where: { slug }, data: { descriptionOverride: null } });
      await prisma.adminAction.deleteMany({ where: { game: { slug } } });
    });

    it('answers VALIDATION_FAILED to text over 2,000 characters and keeps the old text', async () => {
      const { cookie } = await enrolledAdmin();
      const slug = 'sudoku-online';
      const { updatedAt } = await adminGame(cookie, slug);
      for (const body of [
        { description: 'x'.repeat(2001), howToPlay: null, updatedAt },
        { description: null, howToPlay: 'x'.repeat(2001), updatedAt },
        { description: 5, howToPlay: null, updatedAt },
        { description: 'No date', howToPlay: null },
        { description: 'Bad date', howToPlay: null, updatedAt: 'yesterday' },
      ]) {
        const response = await call('PUT', `/v1/admin/games/${slug}/text`, cookie, body);
        expect(response.status).toBe(400);
        expect(await errorCode(response)).toBe('VALIDATION_FAILED');
      }
      const fits = await call('PUT', `/v1/admin/games/${slug}/text`, cookie, {
        description: ` ${'x'.repeat(2000)} `,
        howToPlay: null,
        updatedAt,
      });
      expect(fits.status).toBe(200);
      expect(
        (await prisma.game.findUniqueOrThrow({ where: { slug } })).descriptionOverride,
      ).toHaveLength(2000);
      await prisma.game.update({ where: { slug }, data: { descriptionOverride: null } });
    });

    it('marks and unmarks a Game Same-screen 2-player once, logging and purging each change', async () => {
      const { cookie } = await enrolledAdmin();
      const slug = 'golf-orbit';
      const jobsBefore = (await purgedSlugs()).length;
      const actionsBefore = (await actionsFor(slug)).length;
      const newActions = async () =>
        (await actionsFor(slug)).slice(actionsBefore).map(({ action }) => action);
      const sameScreenSlugs = async (path: string, auth?: string) =>
        ((await (await call('GET', path, auth)).json()) as Envelope<{ slug: string }[]>).data.map(
          (game) => game.slug,
        );

      const marked = await call('POST', `/v1/admin/games/${slug}/same-screen`, cookie);
      expect(marked.status).toBe(200);
      expect(marked.headers.get('cache-control')).toBe('private, no-store');
      expect(((await marked.json()) as Envelope<AdminGame>).data).toMatchObject({
        sameScreenTwoPlayer: true,
      });
      expect(await prisma.game.findUniqueOrThrow({ where: { slug } })).toMatchObject({
        sameScreenTwoPlayer: true,
        sameScreenTwoPlayerOverride: true,
      });
      expect(await newActions()).toEqual(['markSameScreen']);
      expect((await purgedSlugs()).slice(jobsBefore)).toEqual([[slug]]);
      expect(await sameScreenSlugs('/v1/games?sameScreen=true&limit=100')).toContain(slug);
      expect(await sameScreenSlugs('/v1/admin/games?sameScreen=true&limit=100', cookie)).toContain(
        slug,
      );
      expect(
        await sameScreenSlugs('/v1/admin/games?sameScreen=false&limit=100', cookie),
      ).not.toContain(slug);

      expect((await call('POST', `/v1/admin/games/${slug}/same-screen`, cookie)).status).toBe(200);
      expect(await newActions()).toHaveLength(1);
      expect((await purgedSlugs()).slice(jobsBefore)).toHaveLength(1);

      const unmarked = await call('DELETE', `/v1/admin/games/${slug}/same-screen`, cookie);
      expect(unmarked.status).toBe(200);
      expect(((await unmarked.json()) as Envelope<AdminGame>).data).toMatchObject({
        sameScreenTwoPlayer: false,
      });
      expect(await prisma.game.findUniqueOrThrow({ where: { slug } })).toMatchObject({
        sameScreenTwoPlayer: false,
        sameScreenTwoPlayerOverride: false,
      });
      expect(await newActions()).toEqual(['markSameScreen', 'unmarkSameScreen']);
      expect((await purgedSlugs()).slice(jobsBefore)).toEqual([[slug], [slug]]);
      expect(await sameScreenSlugs('/v1/games?sameScreen=true&limit=100')).not.toContain(slug);
      expect(await sameScreenSlugs('/v1/admin/games?sameScreen=false&limit=100', cookie)).toContain(
        slug,
      );

      expect((await call('DELETE', `/v1/admin/games/${slug}/same-screen`, cookie)).status).toBe(
        200,
      );
      expect(await newActions()).toHaveLength(2);
      expect((await purgedSlugs()).slice(jobsBefore)).toHaveLength(2);
      await prisma.game.update({ where: { slug }, data: { sameScreenTwoPlayerOverride: null } });
    });

    it('approves and turns down a Game for the Swipe feed once, logging and purging each change', async () => {
      const { cookie } = await enrolledAdmin();
      const slug = 'golf-orbit';
      const original = await prisma.game.findUniqueOrThrow({
        where: { slug },
        select: { playsOnPhone: true, orientation: true },
      });
      await prisma.game.update({
        where: { slug },
        data: { playsOnPhone: true, orientation: 'portrait', swipeFeedApproved: null },
      });
      const jobsBefore = (await purgedSlugs()).length;
      const actionsBefore = (await actionsFor(slug)).length;
      const newActions = async () =>
        (await actionsFor(slug)).slice(actionsBefore).map(({ action }) => action);
      const listed = async (swipeFeed: string) =>
        (
          (await (
            await call('GET', `/v1/admin/games?swipeFeed=${swipeFeed}&limit=100`, cookie)
          ).json()) as Envelope<{ slug: string }[]>
        ).data.map((game) => game.slug);

      const fresh = await call('GET', `/v1/admin/games/${slug}`, cookie);
      expect(((await fresh.json()) as Envelope<AdminGame>).data).toMatchObject({
        swipeFeedSuggested: false,
        swipeFeedApproved: null,
      });
      expect(await listed('approved')).not.toContain(slug);
      expect(await listed('declined')).not.toContain(slug);

      const approved = await call('POST', `/v1/admin/games/${slug}/swipe-feed`, cookie);
      expect(approved.status).toBe(200);
      expect(approved.headers.get('cache-control')).toBe('private, no-store');
      expect(((await approved.json()) as Envelope<AdminGame>).data).toMatchObject({
        swipeFeedApproved: true,
      });
      expect((await prisma.game.findUniqueOrThrow({ where: { slug } })).swipeFeedApproved).toBe(
        true,
      );
      expect(await newActions()).toEqual(['approveSwipeFeed']);
      expect((await purgedSlugs()).slice(jobsBefore)).toEqual([[slug]]);
      expect(await listed('approved')).toContain(slug);
      expect(await listed('declined')).not.toContain(slug);

      expect((await call('POST', `/v1/admin/games/${slug}/swipe-feed`, cookie)).status).toBe(200);
      expect(await newActions()).toHaveLength(1);
      expect((await purgedSlugs()).slice(jobsBefore)).toHaveLength(1);

      const declined = await call('DELETE', `/v1/admin/games/${slug}/swipe-feed`, cookie);
      expect(declined.status).toBe(200);
      expect(((await declined.json()) as Envelope<AdminGame>).data).toMatchObject({
        swipeFeedApproved: false,
      });
      expect(await newActions()).toEqual(['approveSwipeFeed', 'removeSwipeFeed']);
      expect((await purgedSlugs()).slice(jobsBefore)).toEqual([[slug], [slug]]);
      expect(await listed('declined')).toContain(slug);
      expect(await listed('approved')).not.toContain(slug);

      expect((await call('DELETE', `/v1/admin/games/${slug}/swipe-feed`, cookie)).status).toBe(200);
      expect(await newActions()).toHaveLength(2);
      expect((await purgedSlugs()).slice(jobsBefore)).toHaveLength(2);
      await prisma.game.update({ where: { slug }, data: { ...original, swipeFeedApproved: null } });
    });

    describe('why a Game was turned down for the Swipe feed', () => {
      const slug = 'golf-orbit';
      const path = `/v1/admin/games/${slug}/swipe-feed`;
      let cookie: string;
      let original: Pick<Game, 'playsOnPhone' | 'orientation'>;
      let actionsBefore: number;
      let jobsBefore: number;

      const verdict = async (response: Response) => {
        expect(response.status).toBe(200);
        const { swipeFeedApproved, swipeFeedTurnedDownReason } = (
          (await response.json()) as Envelope<AdminGame>
        ).data;
        return [swipeFeedApproved, swipeFeedTurnedDownReason];
      };
      const newActions = async () =>
        (await actionsFor(slug)).slice(actionsBefore).map(({ action }) => action);
      const newPurges = async () => (await purgedSlugs()).slice(jobsBefore);

      beforeEach(async () => {
        ({ cookie } = await enrolledAdmin());
        original = await prisma.game.findUniqueOrThrow({
          where: { slug },
          select: { playsOnPhone: true, orientation: true },
        });
        await prisma.game.update({
          where: { slug },
          data: { playsOnPhone: true, orientation: 'portrait' },
        });
        actionsBefore = (await actionsFor(slug)).length;
        jobsBefore = (await purgedSlugs()).length;
      });

      afterEach(async () => {
        await prisma.game.update({
          where: { slug },
          data: { ...original, swipeFeedApproved: null, swipeFeedTurnedDownReason: null },
        });
      });

      it('keeps the reason on the Game and lists it, and leaves it null without one', async () => {
        expect(await verdict(await call('DELETE', path, cookie))).toEqual([false, null]);
        expect(await verdict(await call('POST', `${path}/reset`, cookie))).toEqual([null, null]);

        expect(await verdict(await call('DELETE', `${path}?reason=hold-or-aim`, cookie))).toEqual([
          false,
          'hold-or-aim',
        ]);
        const listed = await call('GET', '/v1/admin/games?swipeFeed=declined&limit=100', cookie);
        expect(((await listed.json()) as Envelope<AdminGame[]>).data).toContainEqual(
          expect.objectContaining({ slug, swipeFeedTurnedDownReason: 'hold-or-aim' }),
        );
      });

      it('changes the reason of a Game already turned down once, and keeps it when none is sent', async () => {
        await call('DELETE', path, cookie);
        for (const query of ['?reason=not-fun', '?reason=not-fun', '']) {
          expect(await verdict(await call('DELETE', `${path}${query}`, cookie))).toEqual([
            false,
            'not-fun',
          ]);
        }
        expect(await verdict(await call('DELETE', `${path}?reason=other`, cookie))).toEqual([
          false,
          'other',
        ]);
        expect(await newActions()).toEqual([
          'removeSwipeFeed',
          'removeSwipeFeed',
          'removeSwipeFeed',
        ]);
      });

      it('clears the reason when the Game is approved', async () => {
        await call('DELETE', `${path}?reason=slow-or-broken`, cookie);
        expect(await verdict(await call('POST', path, cookie))).toEqual([true, null]);
      });

      it('resets a verdict and its reason once, logging and purging the change', async () => {
        await call('DELETE', `${path}?reason=ads-in-the-way`, cookie);
        const reset = await call('POST', `${path}/reset`, cookie);
        expect(reset.headers.get('cache-control')).toBe('private, no-store');
        expect(await verdict(reset)).toEqual([null, null]);
        expect(await verdict(await call('POST', `${path}/reset`, cookie))).toEqual([null, null]);
        expect(await newActions()).toEqual(['removeSwipeFeed', 'resetSwipeFeed']);
        expect(await newPurges()).toEqual([[slug], [slug]]);

        await call('POST', path, cookie);
        expect(await verdict(await call('POST', `${path}/reset`, cookie))).toEqual([null, null]);
      });

      it('answers VALIDATION_FAILED to an unknown reason and changes nothing', async () => {
        for (const reason of ['boring', '', 'holdOrAim']) {
          const response = await call('DELETE', `${path}?reason=${reason}`, cookie);
          expect(response.status).toBe(400);
          expect(await errorCode(response)).toBe('VALIDATION_FAILED');
        }
        expect(await verdict(await call('GET', `/v1/admin/games/${slug}`, cookie))).toEqual([
          null,
          null,
        ]);
        expect(await newActions()).toEqual([]);
      });

      it('refuses a reset from a Guest, a Player and another site, and for an unknown Game', async () => {
        const reset = `${path}/reset`;
        expect((await call('POST', reset)).status).toBe(401);
        expect((await call('POST', reset, (await player()).cookie)).status).toBe(404);
        const elsewhere = await call('POST', reset, cookie, undefined, {
          origin: 'https://evil.example',
        });
        expect(await errorCode(elsewhere)).toBe('FORBIDDEN_ORIGIN');
        const unknown = await call('POST', '/v1/admin/games/no-such-game/swipe-feed/reset', cookie);
        expect(await errorCode(unknown)).toBe('GAME_NOT_FOUND');
      });
    });

    it('queues the suggested Games nobody reviewed, drops a reviewed one and names the rules that matched', async () => {
      const { cookie } = await enrolledAdmin();
      const queue = async () =>
        (
          (await (
            await call('GET', '/v1/admin/games?swipeFeed=suggested&limit=100', cookie)
          ).json()) as Envelope<AdminGame[]>
        ).data;
      const detailOf = async (slug: string) =>
        (
          (await (await call('GET', `/v1/admin/games/${slug}`, cookie)).json()) as Envelope<{
            swipeFeedReasons: unknown;
            swipeFeedRank: number | null;
          }>
        ).data;
      const reasonsOf = async (slug: string) => (await detailOf(slug)).swipeFeedReasons;

      const suggested = await queue();
      expect(suggested.map((game) => game.slug).sort()).toEqual([
        'find-the-frog-hidden-objects',
        'mahjong-lines',
        'master-chess',
        'nuts-puzzle-sort-by-color',
        'tile-valley',
      ]);
      expect(suggested.every((game) => game.swipeFeedSuggested)).toBe(true);
      expect(suggested.every((game) => game.swipeFeedApproved === null)).toBe(true);

      expect((await detailOf('mahjong-lines')).swipeFeedRank).toBe(1);
      expect((await detailOf('tile-valley')).swipeFeedRank).toBe(2);
      expect((await detailOf('word-finder')).swipeFeedRank).toBeNull();
      expect(await reasonsOf('mahjong-lines')).toEqual([
        { rule: 'phone', passed: true, match: null },
        { rule: 'orientation', passed: true, match: 'portrait' },
        { rule: 'noClashingControls', passed: true, match: null },
        { rule: 'tapWords', passed: true, match: 'tap' },
      ]);
      expect(await reasonsOf('word-finder')).toContainEqual({
        rule: 'noClashingControls',
        passed: false,
        match: 'swipe',
      });
      expect(await reasonsOf('golf-orbit')).toEqual([
        { rule: 'phone', passed: true, match: null },
        { rule: 'orientation', passed: false, match: 'landscape' },
        { rule: 'noClashingControls', passed: true, match: null },
        { rule: 'noWeakerControls', passed: false, match: 'hold' },
        { rule: 'tapTag', passed: true, match: 'one-button' },
        { rule: 'tapWords', passed: true, match: 'tap' },
      ]);

      const sudoku = { slug: 'sudoku-online' };
      const { id: gameId } = await prisma.game.update({
        where: sudoku,
        data: { swipeFeedSuggested: true },
      });
      const { id: categoryId } = await prisma.category.upsert({
        where: { slug: 'idle-clicker' },
        create: { slug: 'idle-clicker', name: 'Idle & Clicker' },
        update: {},
      });
      await prisma.gameCategory.create({ data: { gameId, categoryId } });
      expect(await reasonsOf(sudoku.slug)).toContainEqual({
        rule: 'tapGenre',
        passed: true,
        match: null,
      });
      await prisma.gameCategory.delete({ where: { gameId_categoryId: { gameId, categoryId } } });
      await prisma.game.update({ where: sudoku, data: { swipeFeedSuggested: false } });

      expect((await call('POST', '/v1/admin/games/mahjong-lines/swipe-feed', cookie)).status).toBe(
        200,
      );
      expect((await call('DELETE', '/v1/admin/games/tile-valley/swipe-feed', cookie)).status).toBe(
        200,
      );
      expect((await queue()).map((game) => game.slug).sort()).toEqual([
        'find-the-frog-hidden-objects',
        'master-chess',
        'nuts-puzzle-sort-by-color',
      ]);
      await prisma.game.updateMany({
        where: { slug: { in: ['mahjong-lines', 'tile-valley'] } },
        data: { swipeFeedApproved: null },
      });
    });

    it('answers GAME_NOT_SWIPE_READY to approving a landscape-only or desktop-only Game', async () => {
      const { cookie } = await enrolledAdmin();
      const slug = 'golf-orbit';
      const original = await prisma.game.findUniqueOrThrow({
        where: { slug },
        select: { playsOnPhone: true, orientation: true },
      });
      const jobsBefore = (await purgedSlugs()).length;
      const actionsBefore = (await actionsFor(slug)).length;
      for (const data of [
        { playsOnPhone: true, orientation: 'landscape' as const },
        { playsOnPhone: false, orientation: 'portrait' as const },
      ]) {
        await prisma.game.update({ where: { slug }, data: { ...data, swipeFeedApproved: null } });
        const response = await call('POST', `/v1/admin/games/${slug}/swipe-feed`, cookie);
        expect(response.status).toBe(409);
        expect(await errorCode(response)).toBe('GAME_NOT_SWIPE_READY');
        expect(
          (await prisma.game.findUniqueOrThrow({ where: { slug } })).swipeFeedApproved,
        ).toBeNull();
      }
      expect(await actionsFor(slug)).toHaveLength(actionsBefore);
      expect(await purgedSlugs()).toHaveLength(jobsBefore);
      expect((await call('DELETE', `/v1/admin/games/${slug}/swipe-feed`, cookie)).status).toBe(200);
      await prisma.game.update({ where: { slug }, data: { ...original, swipeFeedApproved: null } });
    });

    it('refuses a write from another site', async () => {
      const { cookie } = await enrolledAdmin();
      const response = await call('POST', '/v1/admin/games/golf-orbit/hide', cookie, undefined, {
        origin: 'https://evil.example',
      });
      expect(response.status).toBe(403);
      expect(await errorCode(response)).toBe('FORBIDDEN_ORIGIN');
      expect((await prisma.game.findUniqueOrThrow({ where: { slug: 'golf-orbit' } })).status).toBe(
        'active',
      );
    });
  });

  describe('the reports queue', () => {
    interface QueueRow {
      slug: string;
      title: string;
      thumbnailUrl: string;
      status: string;
      hiddenReason: string | null;
      openReports: { reason: string; count: number }[];
      newestAt: string;
    }
    interface Queue {
      data: QueueRow[];
      meta: { nextCursor: string | null };
    }

    const minute = 60 * 1000;
    const reportAt = (
      slug: string,
      reason: 'notLoading' | 'stuck' | 'notFamilySafe' | 'other',
      minutesAgo: number,
    ) =>
      prisma.game.findUniqueOrThrow({ where: { slug } }).then(({ id }) =>
        prisma.report.create({
          data: {
            targetType: 'game',
            gameId: id,
            reason,
            createdAt: new Date(Date.now() - minutesAgo * minute),
          },
        }),
      );

    async function queue(cookie: string, query = ''): Promise<Queue> {
      const response = await call('GET', `/v1/admin/reports${query}`, cookie);
      expect(response.status).toBe(200);
      expect(response.headers.get('cache-control')).toBe('private, no-store');
      return (await response.json()) as Queue;
    }

    const resolve = (cookie: string, slug: string, headers: Record<string, string> = {}) =>
      call('POST', `/v1/admin/games/${slug}/reports/resolve`, cookie, undefined, headers);

    it('groups open reports by Game with a count per reason, newest first, a page at a time', async () => {
      await prisma.report.deleteMany();
      const { cookie } = await enrolledAdmin();
      await reportAt('golf-orbit', 'notLoading', 30);
      await reportAt('golf-orbit', 'notLoading', 20);
      await reportAt('golf-orbit', 'stuck', 5);
      await reportAt('tile-valley', 'other', 10);
      await reportAt('sudoku-online', 'notFamilySafe', 60);
      const resolved = await reportAt('sudoku-online', 'stuck', 1);
      await prisma.report.update({ where: { id: resolved.id }, data: { status: 'resolved' } });

      const { data, meta } = await queue(cookie);
      expect(meta.nextCursor).toBeNull();
      expect(data.map(({ slug }) => slug)).toEqual(['golf-orbit', 'tile-valley', 'sudoku-online']);
      expect(data[0]).toMatchObject({
        slug: 'golf-orbit',
        status: 'active',
        hiddenReason: null,
        openReports: [
          { reason: 'not-loading', count: 2 },
          { reason: 'stuck', count: 1 },
        ],
      });
      expect(data[0]?.title).toEqual(expect.any(String));
      expect(data[0]?.thumbnailUrl).toMatch(/^https:\/\//);
      expect(Date.now() - Date.parse(data[0]?.newestAt ?? '')).toBeGreaterThanOrEqual(5 * minute);
      expect(Date.now() - Date.parse(data[0]?.newestAt ?? '')).toBeLessThan(6 * minute);
      expect(data[2]?.openReports).toEqual([{ reason: 'not-family-safe', count: 1 }]);

      const first = await queue(cookie, '?limit=2');
      expect(first.data.map(({ slug }) => slug)).toEqual(['golf-orbit', 'tile-valley']);
      expect(first.meta.nextCursor).toEqual(expect.any(String));
      const second = await queue(cookie, `?limit=2&cursor=${first.meta.nextCursor ?? ''}`);
      expect(second.data.map(({ slug }) => slug)).toEqual(['sudoku-online']);
      expect(second.meta.nextCursor).toBeNull();

      const bad = await call('GET', '/v1/admin/reports?cursor=nonsense', cookie);
      expect(bad.status).toBe(400);
      expect(await errorCode(bad)).toBe('VALIDATION_FAILED');
    });

    it('resolves a Game once, logging one action, and a later report brings it back', async () => {
      await prisma.report.deleteMany();
      const { cookie } = await enrolledAdmin();
      await reportAt('golf-orbit', 'notLoading', 3);
      await reportAt('golf-orbit', 'other', 2);
      await reportAt('tile-valley', 'stuck', 1);
      const actionsBefore = (await actionsFor('golf-orbit')).length;
      const jobsBefore = (await purgedSlugs()).length;

      const response = await resolve(cookie, 'golf-orbit');
      expect(response.status).toBe(200);
      expect(response.headers.get('cache-control')).toBe('private, no-store');
      expect(((await response.json()) as Envelope<{ resolved: number }>).data).toEqual({
        resolved: 2,
      });
      expect((await queue(cookie)).data.map(({ slug }) => slug)).toEqual(['tile-valley']);
      const actions = (await actionsFor('golf-orbit')).slice(actionsBefore);
      expect(actions.map(({ action }) => action)).toEqual(['resolveReports']);
      expect((await purgedSlugs()).length).toBe(jobsBefore);

      const again = await resolve(cookie, 'golf-orbit');
      expect(((await again.json()) as Envelope<{ resolved: number }>).data).toEqual({
        resolved: 0,
      });
      expect((await actionsFor('golf-orbit')).slice(actionsBefore)).toHaveLength(1);

      const reported = await call('POST', '/v1/reports', undefined, {
        gameSlug: 'golf-orbit',
        reason: 'stuck',
      });
      expect(reported.status).toBe(202);
      const { data } = await queue(cookie);
      expect(data.map(({ slug }) => slug)).toEqual(['golf-orbit', 'tile-valley']);
      expect(data[0]?.openReports).toEqual([{ reason: 'stuck', count: 1 }]);
    });

    it('changes nothing for a Game with no open reports, and answers GAME_NOT_FOUND to an unknown slug', async () => {
      await prisma.report.deleteMany();
      const { cookie } = await enrolledAdmin();
      const actionsBefore = await prisma.adminAction.count();

      const response = await resolve(cookie, 'tile-valley');
      expect(response.status).toBe(200);
      expect(((await response.json()) as Envelope<{ resolved: number }>).data).toEqual({
        resolved: 0,
      });
      expect(await prisma.adminAction.count()).toBe(actionsBefore);
      expect(await queue(cookie)).toEqual({ data: [], meta: { nextCursor: null } });

      const missing = await resolve(cookie, 'no-such-game');
      expect(missing.status).toBe(404);
      expect(await errorCode(missing)).toBe('GAME_NOT_FOUND');
    });

    it('answers non-admins with the guard, and refuses a resolve from another site', async () => {
      await prisma.report.deleteMany();
      await reportAt('golf-orbit', 'stuck', 1);

      const guest = await call('GET', '/v1/admin/reports');
      expect(guest.status).toBe(401);
      expect(await errorCode(guest)).toBe('NOT_SIGNED_IN');
      expect((await resolve('', 'golf-orbit')).status).toBe(401);

      const { cookie: playerCookie } = await player();
      const listed = await call('GET', '/v1/admin/reports', playerCookie);
      expect(listed.status).toBe(404);
      expect(await errorCode(listed)).toBe('NOT_FOUND');
      expect((await resolve(playerCookie, 'golf-orbit')).status).toBe(404);

      const { cookie: unverified } = await admin();
      const refused = await call('GET', '/v1/admin/reports', unverified);
      expect(await errorCode(refused)).toBe('SECOND_FACTOR_SETUP_REQUIRED');

      const { cookie } = await enrolledAdmin();
      const foreign = await resolve(cookie, 'golf-orbit', { origin: 'https://evil.example' });
      expect(foreign.status).toBe(403);
      expect(await errorCode(foreign)).toBe('FORBIDDEN_ORIGIN');
      expect(await prisma.report.count({ where: { status: 'open' } })).toBe(1);
    });
  });

  describe('analytics per day', () => {
    const dayMs = 24 * 60 * 60 * 1000;
    const daysBefore = (date: Date, days: number) =>
      new Date(date.getTime() - days * dayMs).toISOString().slice(0, 10);
    const daily = (cookie: string | undefined, days: string) =>
      call('GET', `/v1/admin/analytics/daily?days=${days}`, cookie);
    interface AnalyticsDay {
      date: string;
      plays: number | null;
      minutes: number | null;
    }
    interface Daily {
      data: { days: AnalyticsDay[] };
      meta: { today: string };
    }
    const metrics = [
      'plays',
      'minutes',
      'swipePlays',
      'swipeMinutes',
      'newAccounts',
      'likes',
      'dislikes',
      'roomsCreated',
      'messagesSent',
      'voiceJoins',
      'voiceMinutes',
    ];

    it('answers non-admins with the guard', async () => {
      const guest = await daily(undefined, '7');
      expect(guest.status).toBe(401);
      expect(await errorCode(guest)).toBe('NOT_SIGNED_IN');
      expect(guest.headers.get('cache-control')).toMatch(/no-store/);

      const { cookie: playerCookie } = await player();
      const listed = await daily(playerCookie, '7');
      expect(listed.status).toBe(404);
      expect(await errorCode(listed)).toBe('NOT_FOUND');

      const { cookie: unverified } = await admin();
      expect(await errorCode(await daily(unverified, '7'))).toBe('SECOND_FACTOR_SETUP_REQUIRED');

      const { email } = await enrolledAdmin();
      const newSession = await signInByEmail(call, resend, email);
      const refused = await daily(newSession, '7');
      expect(refused.status).toBe(403);
      expect(await errorCode(refused)).toBe('SECOND_FACTOR_REQUIRED');
    });

    it('answers one entry per UTC day up to today, oldest first, with null for days not measured', async () => {
      const { cookie } = await enrolledAdmin();
      const now = clock.now();
      const today = daysBefore(now, 0);
      await prisma.siteStatsDaily.deleteMany();
      await prisma.siteStatsDaily.createMany({
        data: [
          { date: new Date(today), plays: 12, minutes: 30 },
          { date: new Date(daysBefore(now, 2)), plays: 0, minutes: 0, newAccounts: 4 },
          { date: new Date(daysBefore(now, 7)), plays: 99, minutes: 99 },
          { date: new Date(daysBefore(now, 20)), plays: 5, minutes: null },
          { date: new Date(daysBefore(now, 40)), plays: 7, minutes: 8 },
        ],
      });

      const response = await daily(cookie, '7');
      expect(response.status).toBe(200);
      expect(response.headers.get('cache-control')).toBe('private, no-store');
      const body = (await response.json()) as Daily;
      expect(body.meta).toEqual({ today });
      expect(body.data.days.map(({ date }) => date)).toEqual(
        [6, 5, 4, 3, 2, 1, 0].map((days) => daysBefore(now, days)),
      );
      expect(Object.keys(body.data.days[0] ?? {}).sort()).toEqual(['date', ...metrics].sort());
      expect(body.data.days[4]).toEqual({
        date: daysBefore(now, 2),
        ...Object.fromEntries(metrics.map((metric) => [metric, null])),
        plays: 0,
        minutes: 0,
        newAccounts: 4,
      });
      expect(body.data.days.map(({ plays, minutes }) => [plays, minutes])).toEqual([
        [null, null],
        [null, null],
        [null, null],
        [null, null],
        [0, 0],
        [null, null],
        [12, 30],
      ]);

      const month = ((await (await daily(cookie, '30')).json()) as Daily).data.days;
      expect(month).toHaveLength(30);
      expect(month[0]?.date).toBe(daysBefore(now, 29));
      expect(month.filter(({ plays }) => plays !== null).map(({ plays }) => plays)).toEqual([
        5, 99, 0, 12,
      ]);
      expect(month.find(({ date }) => date === daysBefore(now, 20))?.minutes).toBeNull();

      const quarter = ((await (await daily(cookie, '90')).json()) as Daily).data.days;
      expect(quarter).toHaveLength(90);
      expect(quarter.at(-1)?.date).toBe(today);
      expect(quarter.filter(({ plays }) => plays !== null)).toHaveLength(5);
    });

    it('answers VALIDATION_FAILED to a range other than 7, 30 or 90 days', async () => {
      const { cookie } = await enrolledAdmin();
      for (const days of ['8', '0', 'week', '']) {
        const response = await daily(cookie, days);
        expect(response.status).toBe(400);
        expect(await errorCode(response)).toBe('VALIDATION_FAILED');
      }
      const missing = await call('GET', '/v1/admin/analytics/daily', cookie);
      expect(missing.status).toBe(400);
    });
  });

  describe('analytics reports waiting', () => {
    interface Waiting {
      openGameReports: number;
      openChatReports: number;
      oldestGameReportAt: string | null;
      oldestChatReportAt: string | null;
    }
    const waiting = (cookie?: string) => call('GET', '/v1/admin/analytics/waiting', cookie);
    const hoursAgo = (hours: number) => new Date(clock.now().getTime() - hours * hour);

    async function waitingNow(cookie: string): Promise<Waiting> {
      const response = await waiting(cookie);
      expect(response.status).toBe(200);
      expect(response.headers.get('cache-control')).toBe('private, no-store');
      return ((await response.json()) as Envelope<Waiting>).data;
    }

    it('answers non-admins with the guard', async () => {
      const guest = await waiting();
      expect(guest.status).toBe(401);
      expect(await errorCode(guest)).toBe('NOT_SIGNED_IN');
      expect(guest.headers.get('cache-control')).toMatch(/no-store/);

      const { cookie: playerCookie } = await player();
      const listed = await waiting(playerCookie);
      expect(listed.status).toBe(404);
      expect(await errorCode(listed)).toBe('NOT_FOUND');

      const { cookie: unverified } = await admin();
      expect(await errorCode(await waiting(unverified))).toBe('SECOND_FACTOR_SETUP_REQUIRED');

      const { email } = await enrolledAdmin();
      const newSession = await signInByEmail(call, resend, email);
      const refused = await waiting(newSession);
      expect(refused.status).toBe(403);
      expect(await errorCode(refused)).toBe('SECOND_FACTOR_REQUIRED');
    });

    it('counts only open reports and chat reports, with the oldest open one of each', async () => {
      const { cookie } = await enrolledAdmin();
      await prisma.report.deleteMany();
      await prisma.chatReport.deleteMany();

      expect(await waitingNow(cookie)).toEqual({
        openGameReports: 0,
        openChatReports: 0,
        oldestGameReportAt: null,
        oldestChatReportAt: null,
      });

      const { id: gameId } = await prisma.game.findFirstOrThrow({ select: { id: true } });
      await prisma.report.createMany({
        data: [
          { targetType: 'game', gameId, reason: 'stuck', createdAt: hoursAgo(3) },
          { targetType: 'game', gameId, reason: 'other', createdAt: hoursAgo(1) },
          {
            targetType: 'game',
            gameId,
            reason: 'notLoading',
            status: 'resolved',
            createdAt: hoursAgo(9),
          },
        ],
      });
      expect(await waitingNow(cookie)).toEqual({
        openGameReports: 2,
        openChatReports: 0,
        oldestGameReportAt: hoursAgo(3).toISOString(),
        oldestChatReportAt: null,
      });

      const [reporter, reported, other] = await Promise.all(
        [player(), player(), player()].map(async (account) => {
          const { email } = await account;
          return (await prisma.user.findUniqueOrThrow({ where: { email } })).id;
        }),
      );
      const chatReport = (
        reportedUserId: string | undefined,
        createdAt: Date,
        status: 'open' | 'dismissed' | 'upheld' = 'open',
      ) => ({
        reporterUserId: reporter ?? '',
        reportedUserId: reportedUserId ?? '',
        reason: 'spam' as const,
        status,
        createdAt,
      });
      await prisma.chatReport.createMany({
        data: [
          chatReport(reported, hoursAgo(5)),
          chatReport(other, hoursAgo(2)),
          chatReport(other, hoursAgo(20), 'dismissed'),
          chatReport(reported, hoursAgo(30), 'upheld'),
        ],
      });
      expect(await waitingNow(cookie)).toEqual({
        openGameReports: 2,
        openChatReports: 2,
        oldestGameReportAt: hoursAgo(3).toISOString(),
        oldestChatReportAt: hoursAgo(5).toISOString(),
      });

      await prisma.report.updateMany({ data: { status: 'resolved' } });
      await prisma.chatReport.updateMany({ data: { status: 'dismissed' } });
      expect(await waitingNow(cookie)).toEqual({
        openGameReports: 0,
        openChatReports: 0,
        oldestGameReportAt: null,
        oldestChatReportAt: null,
      });
    });
  });

  describe('analytics Games', () => {
    const dayMs = 24 * 60 * 60 * 1000;
    const prefix = 'analytics-game-';
    const gamesOf = (cookie: string | undefined, days: string) =>
      call('GET', `/v1/admin/analytics/games?days=${days}`, cookie);
    interface AnalyticsGame {
      slug: string;
      title: string;
      status: string;
      plays: number;
      minutes: number;
      minutesPerPlay: number;
    }
    interface Games {
      data: { top: AnalyticsGame[]; fewMinutes: AnalyticsGame[] };
      meta: { nextCursor: string | null };
    }
    type Seed = Record<string, { status?: 'hidden' | 'broken'; days: [number, number, number][] }>;

    async function seed(games: Seed): Promise<void> {
      const feed = await prisma.feed.findUniqueOrThrow({ where: { name: PLAYGAMA } });
      await prisma.gameStatsDaily.deleteMany();
      await prisma.game.deleteMany({ where: { slug: { startsWith: prefix } } });
      const now = clock.now().getTime();
      for (const [name, { status, days }] of Object.entries(games)) {
        const slug = `${prefix}${name}`;
        const game = await prisma.game.create({
          data: {
            feedId: feed.id,
            feedGameId: slug,
            slug,
            title: `Analytics ${name}`,
            embedUrl: `https://playgama.com/export/game/${slug}`,
            thumbnailUrl: `https://static.playgama.com/${slug}.png`,
            publishedAt: new Date(Date.UTC(2026, 0, 1)),
            ...(status ? { status, hiddenReason: status === 'hidden' ? 'manual' : null } : {}),
          },
        });
        await prisma.gameStatsDaily.createMany({
          data: days.map(([daysAgo, plays, minutes]) => ({
            gameId: game.id,
            date: new Date(new Date(now - daysAgo * dayMs).toISOString().slice(0, 10)),
            plays,
            minutes,
          })),
        });
      }
      const keys = await redis.keys('admin-analytics:games:*');
      if (keys.length > 0) await redis.del(...keys);
    }

    async function read(cookie: string, days = '7'): Promise<Games> {
      const response = await gamesOf(cookie, days);
      expect(response.status).toBe(200);
      expect(response.headers.get('cache-control')).toBe('private, no-store');
      return (await response.json()) as Games;
    }

    const names = (list: AnalyticsGame[]) => list.map(({ slug }) => slug.slice(prefix.length));

    afterAll(async () => {
      await prisma.gameStatsDaily.deleteMany();
      await prisma.game.deleteMany({ where: { slug: { startsWith: prefix } } });
    });

    it('answers non-admins with the guard', async () => {
      const guest = await gamesOf(undefined, '7');
      expect(guest.status).toBe(401);
      expect(guest.headers.get('cache-control')).toMatch(/no-store/);
      const { cookie: playerCookie } = await player();
      expect((await gamesOf(playerCookie, '7')).status).toBe(404);
      const { cookie: unverified } = await admin();
      expect(await errorCode(await gamesOf(unverified, '7'))).toBe('SECOND_FACTOR_SETUP_REQUIRED');
      const { cookie } = await enrolledAdmin();
      expect(await errorCode(await gamesOf(cookie, '8'))).toBe('VALIDATION_FAILED');
    });

    it('ranks top Games by Plays in the range, any status, and lists active Few-minutes Games', async () => {
      const { cookie } = await enrolledAdmin();
      await seed({
        popular: {
          days: [
            [0, 300, 900],
            [6, 100, 300],
            [7, 5000, 0],
          ],
        },
        'few-ok': { days: [[1, 60, 29]] },
        'few-edge': { days: [[1, 60, 30]] },
        'few-49': { days: [[2, 49, 0]] },
        'few-50': {
          days: [
            [2, 25, 0],
            [3, 25, 0],
          ],
        },
        hidden: { status: 'hidden', days: [[0, 200, 0]] },
        broken: { status: 'broken', days: [[0, 150, 10]] },
        old: { days: [[8, 9000, 0]] },
      });

      const week = await read(cookie);
      expect(week.meta).toEqual({ nextCursor: null });
      expect(names(week.data.top)).toEqual([
        'popular',
        'hidden',
        'broken',
        'few-edge',
        'few-ok',
        'few-50',
        'few-49',
      ]);
      expect(week.data.top[0]).toEqual({
        slug: `${prefix}popular`,
        title: 'Analytics popular',
        status: 'active',
        plays: 400,
        minutes: 1200,
        minutesPerPlay: 3,
      });
      expect(week.data.top.find(({ slug }) => slug.endsWith('hidden'))?.status).toBe('hidden');
      expect(week.data.top.find(({ slug }) => slug.endsWith('broken'))?.status).toBe('broken');
      expect(names(week.data.fewMinutes)).toEqual(['few-ok', 'few-50']);
      expect(week.data.fewMinutes[0]?.minutesPerPlay).toBeCloseTo(29 / 60, 2);

      const month = await read(cookie, '30');
      expect(names(month.data.top).slice(0, 2)).toEqual(['old', 'popular']);
      expect(month.data.top[1]?.plays).toBe(5400);
      expect(names(month.data.fewMinutes)).toEqual(['old', 'popular', 'few-ok', 'few-50']);
    });

    it('caps each list at 20 Games', async () => {
      const { cookie } = await enrolledAdmin();
      await seed(
        Object.fromEntries(
          Array.from({ length: 25 }, (_, index) => [
            `many-${String(index).padStart(2, '0')}`,
            { days: [[0, 100 + index, 0]] as [number, number, number][] },
          ]),
        ),
      );
      const { data } = await read(cookie);
      expect(data.top).toHaveLength(20);
      expect(data.fewMinutes).toHaveLength(20);
      expect(names(data.top)[0]).toBe('many-24');
      expect(names(data.fewMinutes).at(-1)).toBe('many-05');
    });

    it('serves a second call within 5 minutes from Redis', async () => {
      const { cookie } = await enrolledAdmin();
      await seed({ cached: { days: [[0, 80, 10]] } });
      expect((await read(cookie)).data.top[0]?.plays).toBe(80);

      await prisma.gameStatsDaily.updateMany({ data: { plays: 500 } });
      expect((await read(cookie)).data.top[0]?.plays).toBe(80);
      const [key] = await redis.keys('admin-analytics:games:7:*');
      expect(key).toBe(`admin-analytics:games:7:${clock.now().toISOString().slice(0, 10)}`);
      const ttl = await redis.ttl(key ?? '');
      expect(ttl).toBeGreaterThan(0);
      expect(ttl).toBeLessThanOrEqual(300);

      await redis.del(key ?? '');
      expect((await read(cookie)).data.top[0]?.plays).toBe(500);
    });
  });

  describe('the admin commands', () => {
    it('closes every Redis connection it opened, so the command ends', async () => {
      const connections = async () =>
        String(await redis.client('LIST'))
          .trim()
          .split('\n').length;
      const before = await connections();

      await command('grant', 'nobody-here@example.com');

      await expect.poll(connections).toBe(before);
    });

    it('grants, resets and revokes the admin role without logging the email', async () => {
      const { cookie, email } = await player();
      const granted = await command('grant', email.toUpperCase());
      expect(granted.code).toBe(0);
      expect(granted.logs).toContain('admin-grant');
      expect(await secondFactorState(cookie)).toBe('setup-required');

      const secret = await setUp(cookie);
      expect((await enable(cookie, codeAt(secret))).status).toBe(200);
      clock.advance(stepMs);
      const reset = await command('reset-2fa', email);
      expect(reset.code).toBe(0);
      expect(await secondFactorState(cookie)).toBe('setup-required');

      const revoked = await command('revoke', email);
      expect(revoked.code).toBe(0);
      expect((await prisma.user.findUniqueOrThrow({ where: { email } })).role).toBe('player');
      expect((await call('GET', '/v1/admin/me', cookie)).status).toBe(401);
      expect(await prisma.adminSecondFactor.count({ where: { user: { email } } })).toBe(0);

      for (const { logs } of [granted, reset, revoked]) {
        expect(logs.toLowerCase()).not.toContain(email.split('@')[0]);
      }
    });

    it('fails without logging the email when no Account has it, or on a bad command', async () => {
      const missing = await command('grant', 'nobody-here@example.com');
      expect(missing.code).toBe(1);
      expect(missing.logs).not.toContain('nobody-here');
      expect((await command('promote', 'someone@example.com')).code).toBe(2);
    });
  });

  describe('the security pass', () => {
    const cachedSession = async (cookie: string) =>
      redis.exists(`session:${sha256(cookie.split('=')[1] ?? '')}`);

    it('asks an admin signed in with Google for two-factor too', async () => {
      const email = `google-admin${nextEmail++}@example.com`;
      const cookie = pairOf(await googleSignIn.signIn(email), sessionCookie) ?? '';
      expect(cookie).not.toBe('');
      await prisma.user.update({ where: { email }, data: { role: 'admin' } });
      expect(await errorCode(await call('GET', '/v1/admin/games', cookie))).toBe(
        'SECOND_FACTOR_SETUP_REQUIRED',
      );

      const secret = await setUp(cookie);
      expect((await enable(cookie, codeAt(secret))).status).toBe(200);
      clock.advance(stepMs);
      const again = pairOf(await googleSignIn.signIn(email), sessionCookie) ?? '';
      expect(again).not.toBe('');
      expect(await errorCode(await call('GET', '/v1/admin/games', again))).toBe(
        'SECOND_FACTOR_REQUIRED',
      );
      expect((await verify(again, codeAt(secret))).status).toBe(200);
      expect((await call('GET', '/v1/admin/games', again)).status).toBe(200);
    });

    it("verifies only the session that entered the code, not the admin's other devices", async () => {
      const { email, secret } = await enrolledAdmin();
      const laptop = await signInByEmail(call, resend, email);
      const tablet = await signInByEmail(call, resend, email);

      expect((await verify(laptop, codeAt(secret))).status).toBe(200);

      expect(await secondFactorState(laptop)).toBe('verified');
      expect(await secondFactorState(tablet)).toBe('required');
      const hidden = await call('POST', '/v1/admin/games/golf-orbit/hide', tablet);
      expect(hidden.status).toBe(403);
      expect(await errorCode(hidden)).toBe('SECOND_FACTOR_REQUIRED');
    });

    it('asks every device for a code from the new set-up after a two-factor reset', async () => {
      const { cookie: phone, email, secret } = await enrolledAdmin();
      const laptop = await signInByEmail(call, resend, email);
      expect((await verify(laptop, codeAt(secret))).status).toBe(200);

      expect((await command('reset-2fa', email)).code).toBe(0);
      const replacement = await setUp(phone);
      expect((await enable(phone, codeAt(replacement))).status).toBe(200);

      expect(await secondFactorState(phone)).toBe('verified');
      expect(await secondFactorState(laptop)).toBe('required');
      expect(await errorCode(await call('GET', '/v1/admin/games', laptop))).toBe(
        'SECOND_FACTOR_REQUIRED',
      );
    });

    it('sees a role change at once and ends every session on revoke, despite the session cache', async () => {
      const { cookie: phone, email, secret } = await enrolledAdmin();
      const laptop = await signInByEmail(call, resend, email);
      expect((await verify(laptop, codeAt(secret))).status).toBe(200);
      for (const cookie of [phone, laptop]) {
        expect((await call('GET', '/v1/admin/games', cookie)).status).toBe(200);
        expect(await cachedSession(cookie)).toBe(1);
      }

      await prisma.user.update({ where: { email }, data: { role: 'player' } });
      expect(await errorCode(await call('GET', '/v1/admin/games', phone))).toBe('NOT_FOUND');
      await prisma.user.update({ where: { email }, data: { role: 'admin' } });
      expect((await call('GET', '/v1/admin/games', phone)).status).toBe(200);

      expect((await command('revoke', email)).code).toBe(0);
      for (const cookie of [phone, laptop]) {
        expect(await cachedSession(cookie)).toBe(0);
        expect(await errorCode(await call('GET', '/v1/admin/games', cookie))).toBe('NOT_SIGNED_IN');
        expect((await call('GET', '/v1/me', cookie)).status).toBe(401);
      }
    });

    it("drops the role and the two-factor set-up when an admin's Account is deleted", async () => {
      const { cookie, email } = await enrolledAdmin();
      const { id } = await prisma.user.findUniqueOrThrow({ where: { email } });

      expect((await call('DELETE', '/v1/me', cookie)).status).toBe(204);

      expect((await prisma.user.findUniqueOrThrow({ where: { id } })).role).toBe('player');
      expect(await prisma.adminSecondFactor.count({ where: { userId: id } })).toBe(0);
      const again = await signInByEmail(call, resend, email);
      expect(await errorCode(await call('GET', '/v1/admin/me', again))).toBe('NOT_FOUND');
    });

    it('writes no email, key, code, cookie, IP or secret to the logs', async () => {
      const email = `log-sample${nextEmail++}@example.com`;
      const ip = '192.0.2.77';
      const fromIp = (method: string, path: string, cookie?: string, body?: unknown) =>
        call(method, path, cookie, body, { 'x-forwarded-for': ip });
      const runCommand = (...args: string[]) =>
        runAdminCommand(
          args,
          testEnv(api.postgres.getConnectionUri(), api.redis.getConnectionUrl()),
        );
      const codes: string[] = [];
      const codeAtLogged = (secret: Buffer, offsetSteps = 0) => {
        const code = codeAt(secret, offsetSteps);
        codes.push(code);
        return code;
      };
      let key = '';
      let phone = '';
      let laptop = '';
      let storedSecret = Buffer.alloc(0);

      const lines = await captureLogs(async () => {
        phone = await signInByEmail(fromIp, resend, email);
        expect(await runCommand('grant', email)).toBe(0);
        const setup = await fromIp('POST', '/v1/admin/second-factor/setup', phone);
        key = ((await setup.json()) as Envelope<Setup>).data.key;
        const secret = base32Decode(key);
        const wrong = codeAtLogged(secret, 3);
        expect(
          (await fromIp('POST', '/v1/admin/second-factor/enable', phone, { code: wrong })).status,
        ).toBe(400);
        const enabling = { code: codeAtLogged(secret) };
        expect(
          (await fromIp('POST', '/v1/admin/second-factor/enable', phone, enabling)).status,
        ).toBe(200);
        const used = await fromIp('POST', '/v1/admin/second-factor/verify', phone, enabling);
        expect(used.status).toBe(400);
        storedSecret = Buffer.from(
          (await prisma.adminSecondFactor.findFirstOrThrow({ where: { user: { email } } }))
            .secretCiphertext,
        );
        clock.advance(stepMs);
        laptop = await signInByEmail(fromIp, resend, email);
        const verifying = { code: codeAtLogged(secret) };
        expect(
          (await fromIp('POST', '/v1/admin/second-factor/verify', laptop, verifying)).status,
        ).toBe(200);
        for (const action of ['hide', 'show']) {
          expect(
            (await fromIp('POST', `/v1/admin/games/golf-orbit/${action}`, laptop)).status,
          ).toBe(200);
        }
        for (const description of [`Ours, by ${email}`, null]) {
          const { updatedAt } = await adminGame(laptop, 'golf-orbit');
          const text = { description, howToPlay: null, updatedAt };
          expect(
            (await fromIp('PUT', '/v1/admin/games/golf-orbit/text', laptop, text)).status,
          ).toBe(200);
        }
        expect(await runCommand('reset-2fa', email)).toBe(0);
        expect(await runCommand('revoke', email)).toBe(0);
      });

      const logged = JSON.stringify(lines);
      expect(lines.some((line) => JSON.stringify(line).includes('admin-action'))).toBe(true);
      const secrets = [
        email,
        email.split('@')[0] ?? '',
        ip,
        key,
        phone.split('=')[1] ?? '',
        laptop.split('=')[1] ?? '',
        adminTotpKey,
        storedSecret.toString('base64'),
        storedSecret.toString('hex'),
      ];
      for (const secret of secrets) {
        expect(secret.length).toBeGreaterThan(4);
        expect(logged).not.toContain(secret);
      }
      expect(codes).toHaveLength(3);
      for (const code of codes) {
        expect(logged).not.toMatch(new RegExp(`(^|[^0-9])${code}([^0-9]|$)`));
      }
    });
  });
});
