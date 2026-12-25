import { applyMigrations, createPrismaClient, type PrismaClient } from '@wgp/db';
import { syncFeed } from '@wgp/worker/feed-sync';
import { PLAYGAMA, playgamaAdapter } from '@wgp/worker/playgama-source';
import playgamaSample from '@wgp/worker/playgama-sample' with { type: 'json' };
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { type FakeResend, startFakeResend } from '../../../infra/ci/fake-resend.mjs';
import { type StartedApi, startApi, webOrigin } from './start-api.js';

interface OwnRating {
  slug: string;
  value: 1 | -1;
}

describe('Ratings over HTTP', () => {
  let api: StartedApi;
  let prisma: PrismaClient;
  let resend: FakeResend;
  let nextIp = 1;
  let nextEmail = 1;
  let nextVoter = 1;

  const freshIp = () => `198.51.100.${nextIp++}`;
  const extraSlugs = Array.from({ length: 4 }, (_, index) => `rated-game-${index + 1}`);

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

  async function signIn(email = `rater${nextEmail++}@example.com`): Promise<string> {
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

  const rate = (cookie: string | undefined, slug: string, value: unknown) =>
    call('PUT', `/v1/ratings/${slug}`, cookie, { value });
  const unrate = (cookie: string | undefined, slug: string) =>
    call('DELETE', `/v1/ratings/${slug}`, cookie);

  async function ownRatings(cookie: string, slugs: string[]): Promise<OwnRating[]> {
    const response = await call('GET', `/v1/me/ratings?slugs=${slugs.join(',')}`, cookie);
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('private, no-store');
    return ((await response.json()) as { data: OwnRating[] }).data;
  }

  async function likedPercent(slug: string): Promise<number | null> {
    const response = await call('GET', `/v1/games/${slug}`);
    expect(response.status).toBe(200);
    return ((await response.json()) as { data: { likedPercent: number | null } }).data.likedPercent;
  }

  async function seedRatings(slug: string, likes: number, dislikes: number): Promise<void> {
    const { id: gameId } = await prisma.game.findUniqueOrThrow({ where: { slug } });
    const values = [...Array<number>(likes).fill(1), ...Array<number>(dislikes).fill(-1)];
    for (const value of values) {
      const { id: userId } = await prisma.user.create({
        data: { email: `voter${nextVoter++}@example.com`, adultConfirmedAt: new Date() },
      });
      await prisma.rating.create({ data: { userId, gameId, value } });
    }
  }

  beforeAll(async () => {
    resend = await startFakeResend();
    api = await startApi([], {
      env: {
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
    await prisma.game.update({
      where: { slug: 'sudoku-online' },
      data: { status: 'hidden', hiddenReason: 'manual' },
    });
    const { feedId, embedUrl, thumbnailUrl } = await prisma.game.findUniqueOrThrow({
      where: { slug: 'golf-orbit' },
    });
    await prisma.game.createMany({
      data: extraSlugs.map((slug) => ({
        feedId,
        feedGameId: slug,
        slug,
        title: slug,
        embedUrl,
        thumbnailUrl,
        publishedAt: new Date('2026-12-01T00:00:00Z'),
      })),
    });
  });

  afterAll(async () => {
    await prisma?.$disconnect();
    await api?.stop();
    await resend?.stop();
  });

  it('likes, changes and removes a Rating, privately', async () => {
    const cookie = await signIn();

    const liked = await rate(cookie, 'golf-orbit', 1);
    expect(liked.status).toBe(204);
    expect(liked.headers.get('cache-control')).toBe('private, no-store');
    expect(await ownRatings(cookie, ['golf-orbit', 'master-chess'])).toEqual([
      { slug: 'golf-orbit', value: 1 },
    ]);

    expect((await rate(cookie, 'golf-orbit', -1)).status).toBe(204);
    expect((await rate(cookie, 'master-chess', 1)).status).toBe(204);
    expect(await ownRatings(cookie, ['golf-orbit', 'master-chess'])).toEqual([
      { slug: 'golf-orbit', value: -1 },
      { slug: 'master-chess', value: 1 },
    ]);

    const removed = await unrate(cookie, 'golf-orbit');
    expect(removed.status).toBe(204);
    expect(removed.headers.get('cache-control')).toBe('private, no-store');
    expect((await unrate(cookie, 'golf-orbit')).status).toBe(204);
    expect(await ownRatings(cookie, ['golf-orbit', 'master-chess'])).toEqual([
      { slug: 'master-chess', value: 1 },
    ]);
  });

  it("keeps each Account's Ratings to itself", async () => {
    const mine = await signIn();
    const theirs = await signIn();

    expect((await rate(mine, 'golf-orbit', 1)).status).toBe(204);

    expect(await ownRatings(theirs, ['golf-orbit'])).toEqual([]);
  });

  it('answers GAME_NOT_FOUND when rating an unknown or Hidden Game, and skips them when reading', async () => {
    const cookie = await signIn();

    for (const slug of ['no-such-game', 'sudoku-online']) {
      const response = await rate(cookie, slug, 1);
      expect(response.status).toBe(404);
      expect(await response.json()).toMatchObject({ error: { code: 'GAME_NOT_FOUND' } });
    }
    expect(await ownRatings(cookie, ['no-such-game', 'sudoku-online'])).toEqual([]);
  });

  it('refuses a value other than 1 or -1, and a bad slugs list', async () => {
    const cookie = await signIn();

    for (const value of [0, 2, '1', null, undefined]) {
      const response = await rate(cookie, 'golf-orbit', value);
      expect(response.status).toBe(400);
      expect(await response.json()).toMatchObject({ error: { code: 'VALIDATION_FAILED' } });
    }
    for (const query of ['', '?slugs=', '?slugs=Not%20A%20Slug']) {
      const response = await call('GET', `/v1/me/ratings${query}`, cookie);
      expect(response.status).toBe(400);
    }
    expect(await ownRatings(cookie, ['golf-orbit'])).toEqual([]);
  });

  it('answers NOT_SIGNED_IN to a Guest', async () => {
    for (const response of [
      await rate(undefined, 'golf-orbit', 1),
      await unrate(undefined, 'golf-orbit'),
      await call('GET', '/v1/me/ratings?slugs=golf-orbit'),
    ]) {
      expect(response.status).toBe(401);
      expect(await response.json()).toMatchObject({ error: { code: 'NOT_SIGNED_IN' } });
    }
  });

  it('refuses a Rating from another site', async () => {
    const cookie = await signIn();

    const response = await fetch(`${api.baseUrl}/v1/ratings/golf-orbit`, {
      method: 'PUT',
      headers: {
        cookie,
        origin: 'https://evil.example',
        'content-type': 'application/json',
        'x-forwarded-for': freshIp(),
      },
      body: JSON.stringify({ value: 1 }),
    });

    expect(response.status).toBe(403);
    expect(await response.json()).toMatchObject({ error: { code: 'FORBIDDEN_ORIGIN' } });
    expect(await ownRatings(cookie, ['golf-orbit'])).toEqual([]);
  });

  it('limits Rating writes to 60 per Account per minute', async () => {
    const cookie = await signIn();
    const other = await signIn();

    for (let round = 0; round < 30; round += 1) {
      expect((await rate(cookie, 'golf-orbit', 1)).status).toBe(204);
      expect((await unrate(cookie, 'golf-orbit')).status).toBe(204);
    }

    for (const limited of [
      await rate(cookie, 'golf-orbit', 1),
      await unrate(cookie, 'golf-orbit'),
    ]) {
      expect(limited.status).toBe(429);
      expect(await limited.json()).toMatchObject({ error: { code: 'RATE_LIMITED' } });
    }
    expect(await ownRatings(cookie, ['golf-orbit'])).toEqual([]);
    expect((await rate(other, 'golf-orbit', 1)).status).toBe(204);
  });

  it('shows no likedPercent below 20 Ratings and the rounded share of Likes from 20', async () => {
    const [slug] = extraSlugs as [string];
    await seedRatings(slug, 12, 7);
    expect(await likedPercent(slug)).toBeNull();

    const cookie = await signIn();
    expect((await rate(cookie, slug, 1)).status).toBe(204);

    expect(await likedPercent(slug)).toBe(65);
    expect((await rate(cookie, slug, -1)).status).toBe(204);
    expect(await likedPercent(slug)).toBe(60);
    expect((await unrate(cookie, slug)).status).toBe(204);
    expect(await likedPercent(slug)).toBeNull();
  });

  it("drops a deleted Account's Ratings from the totals", async () => {
    const slug = extraSlugs[1] ?? '';
    await seedRatings(slug, 10, 10);
    const cookie = await signIn();
    expect((await rate(cookie, slug, 1)).status).toBe(204);
    expect((await rate(cookie, 'golf-orbit', 1)).status).toBe(204);
    expect(await likedPercent(slug)).toBe(52);

    expect((await call('DELETE', '/v1/me', cookie)).status).toBe(204);

    expect(await likedPercent(slug)).toBe(50);
    expect(await prisma.rating.count({ where: { user: { deletedAt: { not: null } } } })).toBe(0);
  });

  describe('Likes and Dislikes given per day', () => {
    const utcToday = () => new Date(new Date().toISOString().slice(0, 10));

    async function given(date = utcToday()) {
      const row = await prisma.siteStatsDaily.findUnique({ where: { date } });
      return { likes: Number(row?.likes ?? 0), dislikes: Number(row?.dislikes ?? 0) };
    }

    beforeEach(async () => {
      await prisma.siteStatsDaily.deleteMany();
    });

    it('counts a Like and a changed Rating when given, and nothing for a repeat', async () => {
      const cookie = await signIn();

      await rate(cookie, 'golf-orbit', 1);
      await rate(cookie, 'golf-orbit', 1);
      expect(await given()).toEqual({ likes: 1, dislikes: 0 });

      await rate(cookie, 'golf-orbit', -1);
      expect(await given()).toEqual({ likes: 1, dislikes: 1 });
    });

    it('keeps the count when the Rating is removed or its Account deleted, and still counts later ones', async () => {
      const leaving = await signIn();
      const staying = await signIn();
      await rate(leaving, 'golf-orbit', 1);
      await rate(staying, 'golf-orbit', -1);

      expect((await unrate(staying, 'golf-orbit')).status).toBe(204);
      expect((await call('DELETE', '/v1/me', leaving)).status).toBe(204);
      expect(await given()).toEqual({ likes: 1, dislikes: 1 });

      await rate(staying, 'master-chess', 1);
      expect(await given()).toEqual({ likes: 2, dislikes: 1 });
    });

    it('leaves an earlier day alone when its Ratings go or change', async () => {
      const cookie = await signIn();
      await rate(cookie, 'golf-orbit', 1);
      await rate(cookie, 'master-chess', 1);
      const earlier = new Date(utcToday().getTime() - 3 * 24 * 60 * 60 * 1000);
      await prisma.siteStatsDaily.updateMany({ data: { date: earlier } });

      await unrate(cookie, 'golf-orbit');
      await rate(cookie, 'master-chess', -1);

      expect(await given(earlier)).toEqual({ likes: 2, dislikes: 0 });
      expect(await given()).toEqual({ likes: 0, dislikes: 1 });
    });

    it('counts Guest Ratings once, on the day sign-in saves them', async () => {
      const cookie = await signIn();
      const merge = () =>
        call('POST', '/v1/library/merge', cookie, {
          recentlyPlayed: [],
          ratings: [
            { slug: 'golf-orbit', value: 1 },
            { slug: 'master-chess', value: -1 },
          ],
        });

      expect((await merge()).status).toBe(200);
      expect((await merge()).status).toBe(200);

      expect(await given()).toEqual({ likes: 1, dislikes: 1 });
    });
  });

  it('fills only unrated Games from Guest Ratings at sign-in, and a second merge changes nothing', async () => {
    const email = `rater${nextEmail++}@example.com`;
    const cookie = await signIn(email);
    expect((await rate(cookie, 'golf-orbit', -1)).status).toBe(204);
    const guestRatings = [
      { slug: 'golf-orbit', value: 1 },
      { slug: 'master-chess', value: 1 },
      { slug: 'rated-game-4', value: -1 },
      { slug: 'sudoku-online', value: 1 },
      { slug: 'no-such-game', value: 1 },
    ];
    const merge = () =>
      call('POST', '/v1/library/merge', cookie, { recentlyPlayed: [], ratings: guestRatings });
    const rows = () =>
      prisma.rating.findMany({
        where: { user: { email } },
        orderBy: { gameId: 'asc' },
      });

    expect((await merge()).status).toBe(200);

    expect(
      await ownRatings(cookie, ['golf-orbit', 'master-chess', 'rated-game-4', 'sudoku-online']),
    ).toEqual([
      { slug: 'golf-orbit', value: -1 },
      { slug: 'master-chess', value: 1 },
      { slug: 'rated-game-4', value: -1 },
    ]);
    const before = await rows();

    expect((await merge()).status).toBe(200);

    expect(await rows()).toEqual(before);
  });

  it('refuses Guest Ratings that are not slugs with 1 or -1', async () => {
    const cookie = await signIn();

    for (const ratings of [
      'golf-orbit',
      [{ slug: 'golf-orbit', value: 2 }],
      [{ slug: 'Not A Slug', value: 1 }],
      Array.from({ length: 101 }, (_, index) => ({ slug: `game-${index}`, value: 1 })),
    ]) {
      const response = await call('POST', '/v1/library/merge', cookie, {
        recentlyPlayed: [],
        ratings,
      });
      expect(response.status).toBe(400);
      expect(await response.json()).toMatchObject({ error: { code: 'VALIDATION_FAILED' } });
    }
  });
});
