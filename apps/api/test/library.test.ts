import { applyMigrations, createPrismaClient, type PrismaClient } from '@wgp/db';
import { PLAYGAMA, syncFeed } from '@wgp/worker/feed-sync';
import playgamaSample from '@wgp/worker/playgama-sample' with { type: 'json' };
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { type FakeResend, startFakeResend } from '../../../infra/ci/fake-resend.mjs';
import { type StartedApi, startApi, webOrigin } from './start-api.js';

interface Library {
  data: { favorites: { slug: string; title: string; thumbnailUrl: string }[] };
}

describe('Favorites and the Library over HTTP', () => {
  let api: StartedApi;
  let prisma: PrismaClient;
  let resend: FakeResend;
  let nextIp = 1;
  let nextEmail = 1;

  const freshIp = () => `192.0.2.${nextIp++}`;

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

  async function signIn(): Promise<string> {
    const email = `library${nextEmail++}@example.com`;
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

  async function favoriteSlugs(cookie: string): Promise<string[]> {
    const response = await library(cookie);
    expect(response.status).toBe(200);
    return ((await response.json()) as Library).data.favorites.map(({ slug }) => slug);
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
    await syncFeed(prisma, PLAYGAMA, async () => playgamaSample);
    await prisma.game.update({
      where: { slug: 'sudoku-online' },
      data: { status: 'hidden', hiddenReason: 'manual' },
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

  it('answers NOT_SIGNED_IN to a Guest or an ended session', async () => {
    const cookie = await signIn();
    await call('POST', '/v1/auth/sign-out', cookie);

    for (const who of [undefined, '__Host-session=not-a-session', cookie]) {
      for (const response of [
        await library(who),
        await save(who, 'golf-orbit'),
        await remove(who, 'golf-orbit'),
      ]) {
        expect(response.status).toBe(401);
        expect(response.headers.get('cache-control')).toContain('no-store');
        expect(await response.json()).toMatchObject({ error: { code: 'NOT_SIGNED_IN' } });
      }
    }
  });

  it('limits Favorite writes to 60 per Account per minute', async () => {
    const cookie = await signIn();
    const other = await signIn();

    for (let write = 0; write < 60; write += 1) {
      const response =
        write % 2 === 0 ? await save(cookie, 'golf-orbit') : await remove(cookie, 'golf-orbit');
      expect(response.status).toBe(204);
    }

    const limited = await remove(cookie, 'golf-orbit');
    expect(limited.status).toBe(429);
    expect(await limited.json()).toMatchObject({ error: { code: 'RATE_LIMITED' } });
    expect((await library(cookie)).status).toBe(200);
    expect((await save(other, 'golf-orbit')).status).toBe(204);
  });

  it('refuses a Favorite write from another site', async () => {
    const cookie = await signIn();

    const response = await fetch(`${api.baseUrl}/v1/library/favorites/golf-orbit`, {
      method: 'PUT',
      headers: { cookie, origin: 'https://evil.example', 'x-forwarded-for': freshIp() },
    });

    expect(response.status).toBe(403);
    expect(await response.json()).toMatchObject({ error: { code: 'FORBIDDEN_ORIGIN' } });
    expect(await favoriteSlugs(cookie)).toEqual([]);
  });
});
