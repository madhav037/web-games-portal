import { applyMigrations, createPrismaClient, type PrismaClient } from '@wgp/db';
import { syncFeed } from '@wgp/worker/feed-sync';
import { PLAYGAMA, playgamaAdapter } from '@wgp/worker/playgama-source';
import playgamaSample from '@wgp/worker/playgama-sample' with { type: 'json' };
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { type FakeResend, startFakeResend } from '../../../infra/ci/fake-resend.mjs';
import { type StartedApi, startApi, webOrigin } from './start-api.js';

interface Tile {
  slug: string;
  title: string;
  thumbnailUrl: string;
}

interface Library {
  data: { favorites: Tile[]; recentlyPlayed: Tile[] };
}

describe('Favorites and the Library over HTTP', () => {
  let api: StartedApi;
  let prisma: PrismaClient;
  let resend: FakeResend;
  let nextIp = 1;
  let nextEmail = 1;

  const freshIp = () => `192.0.2.${nextIp++}`;
  const extraSlugs = Array.from({ length: 26 }, (_, index) => `extra-game-${index + 1}`);

  function call(method: string, path: string, cookie?: string, body?: unknown) {
    return fetch(`${api.baseUrl}${path}`, {
      method,
      headers: {
        'x-forwarded-for': freshIp(),
        ...(body === undefined ? {} : { 'content-type': 'application/json' }),
        ...(cookie ? { cookie } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  }

  async function signIn(email = `library${nextEmail++}@example.com`): Promise<string> {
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

  const save = (cookie: string | undefined, slug: string) =>
    call('PUT', `/v1/library/favorites/${slug}`, cookie);
  const remove = (cookie: string | undefined, slug: string) =>
    call('DELETE', `/v1/library/favorites/${slug}`, cookie);
  const library = (cookie?: string) => call('GET', '/v1/library', cookie);

  const played = (cookie: string | undefined, slug: string) =>
    call('PUT', `/v1/library/history/${slug}`, cookie);
  const merge = (cookie: string | undefined, recentlyPlayed: unknown) =>
    call('POST', '/v1/library/merge', cookie, { recentlyPlayed });

  async function libraryData(cookie: string): Promise<Library['data']> {
    const response = await library(cookie);
    expect(response.status).toBe(200);
    return ((await response.json()) as Library).data;
  }

  async function favoriteSlugs(cookie: string): Promise<string[]> {
    return (await libraryData(cookie)).favorites.map(({ slug }) => slug);
  }

  async function recentSlugs(cookie: string): Promise<string[]> {
    return (await libraryData(cookie)).recentlyPlayed.map(({ slug }) => slug);
  }

  async function historyRows(cookie: string) {
    const {
      data: { email },
    } = (await (await call('GET', '/v1/me', cookie)).json()) as {
      data: { email: string };
    };
    return prisma.playHistory.findMany({
      where: { user: { email } },
      orderBy: { gameId: 'asc' },
    });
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

  it('adds Favorites and lists them newest first as Game tiles, privately', async () => {
    const cookie = await signIn();

    for (const slug of ['golf-orbit', 'master-chess']) {
      const response = await save(cookie, slug);
      expect(response.status).toBe(204);
      expect(response.headers.get('cache-control')).toBe('private, no-store');
    }

    const response = await library(cookie);
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('private, no-store');
    const body = (await response.json()) as Library;
    expect(body.data.favorites.map(({ slug }) => slug)).toEqual(['master-chess', 'golf-orbit']);
    expect(body.data.favorites[0]).toMatchObject({
      title: expect.any(String),
      thumbnailUrl: expect.stringMatching(/^https:/),
    });
  });

  it('keeps one Favorite per Game when the heart is tapped twice', async () => {
    const cookie = await signIn();

    expect((await save(cookie, 'golf-orbit')).status).toBe(204);
    expect((await save(cookie, 'golf-orbit')).status).toBe(204);

    expect(await favoriteSlugs(cookie)).toEqual(['golf-orbit']);
  });

  it('removes a Favorite, and removing one that is not saved also answers 204', async () => {
    const cookie = await signIn();
    await save(cookie, 'golf-orbit');
    await save(cookie, 'master-chess');

    expect((await remove(cookie, 'golf-orbit')).status).toBe(204);
    expect((await remove(cookie, 'golf-orbit')).status).toBe(204);

    expect(await favoriteSlugs(cookie)).toEqual(['master-chess']);
  });

  it("keeps each Account's Favorites to itself", async () => {
    const first = await signIn();
    const second = await signIn();
    await save(first, 'golf-orbit');

    expect(await favoriteSlugs(second)).toEqual([]);
  });

  it('answers GAME_NOT_FOUND when saving an unknown or Hidden Game', async () => {
    const cookie = await signIn();

    for (const slug of ['sudoku-online', 'no-such-game']) {
      const response = await save(cookie, slug);
      expect(response.status).toBe(404);
      expect(await response.json()).toMatchObject({ error: { code: 'GAME_NOT_FOUND' } });
    }
  });

  it('drops a Favorite out of the Library while its Game is Hidden', async () => {
    const cookie = await signIn();
    await save(cookie, 'golf-orbit');
    await save(cookie, 'master-chess');

    await prisma.game.update({
      where: { slug: 'golf-orbit' },
      data: { status: 'hidden', hiddenReason: 'manual' },
    });
    try {
      expect(await favoriteSlugs(cookie)).toEqual(['master-chess']);
    } finally {
      await prisma.game.update({
        where: { slug: 'golf-orbit' },
        data: { status: 'active', hiddenReason: null },
      });
    }

    expect(await favoriteSlugs(cookie)).toEqual(['master-chess', 'golf-orbit']);
  });

  it('keeps Recently played on the Account, newest first, counting every play', async () => {
    const cookie = await signIn();

    for (const slug of ['golf-orbit', 'master-chess', 'golf-orbit']) {
      const response = await played(cookie, slug);
      expect(response.status).toBe(204);
      expect(response.headers.get('cache-control')).toBe('private, no-store');
    }

    const { recentlyPlayed } = await libraryData(cookie);
    expect(recentlyPlayed.map(({ slug }) => slug)).toEqual(['golf-orbit', 'master-chess']);
    expect(recentlyPlayed[0]).toMatchObject({
      title: expect.any(String),
      thumbnailUrl: expect.stringMatching(/^https:/),
    });
    const counts = Object.fromEntries(
      (await historyRows(cookie)).map((row) => [row.gameId, Number(row.playCount)]),
    );
    expect(Object.values(counts).sort()).toEqual([1, 2]);
  });

  it('answers GAME_NOT_FOUND when playing an unknown or Hidden Game', async () => {
    const cookie = await signIn();

    for (const slug of ['sudoku-online', 'no-such-game']) {
      const response = await played(cookie, slug);
      expect(response.status).toBe(404);
      expect(await response.json()).toMatchObject({ error: { code: 'GAME_NOT_FOUND' } });
    }
    expect(await recentSlugs(cookie)).toEqual([]);
  });

  it('shows only the newest 24 of Recently played and drops Hidden Games', async () => {
    const cookie = await signIn();
    const slugs = extraSlugs;

    expect((await merge(cookie, slugs.slice(0, 24))).status).toBe(200);
    expect((await played(cookie, slugs[24] ?? '')).status).toBe(204);
    expect((await played(cookie, slugs[25] ?? '')).status).toBe(204);

    expect(await recentSlugs(cookie)).toEqual([slugs[25], slugs[24], ...slugs.slice(0, 22)]);

    await prisma.game.update({
      where: { slug: slugs[25] },
      data: { status: 'hidden', hiddenReason: 'manual' },
    });
    try {
      expect((await recentSlugs(cookie))[0]).toBe(slugs[24]);
    } finally {
      await prisma.game.update({
        where: { slug: slugs[25] },
        data: { status: 'active', hiddenReason: null },
      });
    }
  });

  it("merges the device's Recently played in device order and answers the Library", async () => {
    const cookie = await signIn();

    const response = await merge(cookie, [
      'master-chess',
      'no-such-game',
      'sudoku-online',
      'golf-orbit',
    ]);

    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('private, no-store');
    const body = (await response.json()) as Library;
    expect(body.data.recentlyPlayed.map(({ slug }) => slug)).toEqual([
      'master-chess',
      'golf-orbit',
    ]);
    expect(body.data.favorites).toEqual([]);
    expect(await recentSlugs(cookie)).toEqual(['master-chess', 'golf-orbit']);
  });

  it('changes nothing when the same merge runs a second time', async () => {
    const cookie = await signIn();
    await played(cookie, 'golf-orbit');
    await merge(cookie, ['master-chess', 'golf-orbit']);
    const before = await historyRows(cookie);

    expect((await merge(cookie, ['master-chess', 'golf-orbit'])).status).toBe(200);

    expect(await historyRows(cookie)).toEqual(before);
    expect(before.map((row) => Number(row.playCount)).sort()).toEqual([1, 1]);
  });

  it('keeps the later time per Game when another device merges', async () => {
    const email = `library${nextEmail++}@example.com`;
    const phone = await signIn(email);
    await played(phone, 'golf-orbit');
    await played(phone, 'master-chess');
    const laptop = await signIn(email);
    await played(phone, 'extra-game-1');

    await merge(laptop, ['golf-orbit', 'extra-game-1', 'extra-game-2']);

    expect(await recentSlugs(phone)).toEqual([
      'extra-game-1',
      'golf-orbit',
      'extra-game-2',
      'master-chess',
    ]);
  });

  it('merges a device list that names the same Game twice, keeping its newest place', async () => {
    const cookie = await signIn();

    const response = await merge(cookie, ['golf-orbit', 'master-chess', 'golf-orbit']);

    expect(response.status).toBe(200);
    expect(await recentSlugs(cookie)).toEqual(['golf-orbit', 'master-chess']);
  });

  it('refuses a merge that is not a list of slugs', async () => {
    const cookie = await signIn();

    for (const recentlyPlayed of ['golf-orbit', ['Not A Slug'], Array(25).fill('golf-orbit')]) {
      const response = await merge(cookie, recentlyPlayed);
      expect(response.status).toBe(400);
      expect(await response.json()).toMatchObject({ error: { code: 'VALIDATION_FAILED' } });
    }
  });

  it('answers NOT_SIGNED_IN to a Guest or an ended session', async () => {
    const cookie = await signIn();
    await call('POST', '/v1/auth/sign-out', cookie);

    for (const who of [undefined, '__Host-session=not-a-session', cookie]) {
      for (const response of [
        await library(who),
        await save(who, 'golf-orbit'),
        await remove(who, 'golf-orbit'),
        await played(who, 'golf-orbit'),
        await merge(who, ['golf-orbit']),
      ]) {
        expect(response.status).toBe(401);
        expect(response.headers.get('cache-control')).toContain('no-store');
        expect(await response.json()).toMatchObject({ error: { code: 'NOT_SIGNED_IN' } });
      }
    }
  });

  it('limits Favorite and history writes to 60 per Account per minute', async () => {
    const cookie = await signIn();
    const other = await signIn();

    for (let round = 0; round < 20; round += 1) {
      for (const write of [save, remove, played]) {
        expect((await write(cookie, 'golf-orbit')).status).toBe(204);
      }
    }

    for (const limited of [
      await remove(cookie, 'golf-orbit'),
      await played(cookie, 'golf-orbit'),
      await merge(cookie, ['golf-orbit']),
    ]) {
      expect(limited.status).toBe(429);
      expect(await limited.json()).toMatchObject({ error: { code: 'RATE_LIMITED' } });
    }
    expect((await library(cookie)).status).toBe(200);
    expect((await save(other, 'golf-orbit')).status).toBe(204);
  });

  it('refuses a Library write from another site', async () => {
    const cookie = await signIn();

    for (const path of ['favorites/golf-orbit', 'history/golf-orbit']) {
      const response = await fetch(`${api.baseUrl}/v1/library/${path}`, {
        method: 'PUT',
        headers: { cookie, origin: 'https://evil.example', 'x-forwarded-for': freshIp() },
      });
      expect(response.status).toBe(403);
      expect(await response.json()).toMatchObject({ error: { code: 'FORBIDDEN_ORIGIN' } });
    }
    expect(await libraryData(cookie)).toEqual({ favorites: [], recentlyPlayed: [] });
  });
});
