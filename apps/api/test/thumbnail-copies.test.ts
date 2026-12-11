import type { INestApplication } from '@nestjs/common';
import { applyMigrations, createPrismaClient, type PrismaClient } from '@wgp/db';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { type FakeResend, startFakeResend } from '../../../infra/ci/fake-resend.mjs';
import { createApp } from '../src/app.js';
import { signInByEmail } from './sign-in.js';
import { type StartedApi, startApi, testEnv } from './start-api.js';

const publicUrl = 'http://127.0.0.1:3007/thumbnails';
const keyed = 'thumbnails/v1/copied-game/0123456789abcdef';
const squareKeyed = 'thumbnails/v1/copied-game/fedcba9876543210';
const feedArt = (slug: string) => `https://static.playgama.com/p-img/${slug}/big.png?width=448`;
const squareFeedArt = (slug: string) => `https://static.playgama.com/p-img/${slug}/square.png`;
const srcSetOf = (key: string) =>
  [160, 320, 480, 640, 960, 1280]
    .map((width) => `${publicUrl}/${key}/w${width}.webp ${width}w`)
    .join(', ');
const ourSrcSet = srcSetOf(keyed);

interface Art {
  slug: string;
  thumbnailUrl: string;
  thumbnailSrcSet: string | null;
  squareThumbnailUrl: string | null;
  squareThumbnailSrcSet: string | null;
}

interface CategoryArt {
  slug: string;
  thumbnailUrl: string | null;
  thumbnailSrcSet: string | null;
}

describe('Thumbnail copies over HTTP', () => {
  let api: StartedApi;
  let unconfigured: INestApplication;
  let prisma: PrismaClient;
  let resend: FakeResend;

  async function get<T>(baseUrl: string, path: string, cookie?: string): Promise<T> {
    const response = await fetch(`${baseUrl}${path}`, { headers: cookie ? { cookie } : {} });
    expect(response.status).toBe(200);
    return ((await response.json()) as { data: T }).data;
  }

  const art = ({
    slug,
    thumbnailUrl,
    thumbnailSrcSet,
    squareThumbnailUrl,
    squareThumbnailSrcSet,
  }: Art) => ({
    slug,
    thumbnailUrl,
    thumbnailSrcSet,
    squareThumbnailUrl,
    squareThumbnailSrcSet,
  });

  const categoryArt = ({ slug, thumbnailUrl, thumbnailSrcSet }: CategoryArt) => ({
    slug,
    thumbnailUrl,
    thumbnailSrcSet,
  });

  beforeAll(async () => {
    resend = await startFakeResend();
    api = await startApi([], {
      env: {
        THUMBNAIL_PUBLIC_URL: `${publicUrl}/`,
        RESEND_BASE_URL: resend.url,
        RESEND_API_KEY: 're_test_fake',
        RESEND_FROM: 'playnest <sign-in@example.com>',
      },
    });
    const databaseUrl = api.postgres.getConnectionUri();
    applyMigrations(databaseUrl);
    prisma = createPrismaClient(databaseUrl);
    const feed = await prisma.feed.create({ data: { name: 'Playgama' } });
    await prisma.game.createMany({
      data: ['copied-game', 'feed-only-game'].map((slug, index) => ({
        feedId: feed.id,
        feedGameId: slug,
        slug,
        title: slug === 'copied-game' ? 'Copied Game' : 'Feed Only Game',
        embedUrl: `https://playgama.com/export/game/${slug}`,
        thumbnailUrl: feedArt(slug),
        thumbnailKey: slug === 'copied-game' ? keyed : null,
        squareThumbnailUrl: squareFeedArt(slug),
        squareThumbnailKey: slug === 'copied-game' ? squareKeyed : null,
        publishedAt: new Date(Date.UTC(2026, 11, 1) + index),
      })),
    });
    for (const [slug, category] of [
      ['copied-game', 'puzzle'],
      ['feed-only-game', 'action'],
    ] as const) {
      await prisma.category.create({
        data: {
          slug: category,
          name: category,
          games: { create: { game: { connect: { slug } } } },
        },
      });
    }
    unconfigured = await createApp(
      testEnv(databaseUrl, api.redis.getConnectionUrl(), { THUMBNAIL_PUBLIC_URL: '' }),
    );
    await unconfigured.listen(0);
  });

  afterAll(async () => {
    await resend?.stop();
    await unconfigured?.close();
    await prisma?.$disconnect();
    await api?.stop();
  });

  const copied = {
    slug: 'copied-game',
    thumbnailUrl: `${publicUrl}/${keyed}/w640.webp`,
    thumbnailSrcSet: ourSrcSet,
    squareThumbnailUrl: `${publicUrl}/${squareKeyed}/w640.webp`,
    squareThumbnailSrcSet: srcSetOf(squareKeyed),
  };
  const feedOnly = {
    slug: 'feed-only-game',
    thumbnailUrl: feedArt('feed-only-game'),
    thumbnailSrcSet: null,
    squareThumbnailUrl: squareFeedArt('feed-only-game'),
    squareThumbnailSrcSet: null,
  };

  it('answers our 640 px copy and a six-width srcset for a Game with a copy, and the Feed art otherwise', async () => {
    const games = await get<Art[]>(api.baseUrl, '/v1/games');
    expect(games.map(art)).toEqual([feedOnly, copied]);
    expect(art(await get<Art>(api.baseUrl, '/v1/games/copied-game'))).toEqual(copied);
    expect(art(await get<Art>(api.baseUrl, '/v1/games/feed-only-game'))).toEqual(feedOnly);
  });

  it('answers our share.jpg on the Game page for a Game with a copy, and null otherwise', async () => {
    const copiedGame = await get<{ shareImageUrl: string | null }>(
      api.baseUrl,
      '/v1/games/copied-game',
    );
    expect(copiedGame.shareImageUrl).toBe(`${publicUrl}/${keyed}/share.jpg`);
    const feedOnlyGame = await get<{ shareImageUrl: string | null }>(
      api.baseUrl,
      '/v1/games/feed-only-game',
    );
    expect(feedOnlyGame.shareImageUrl).toBeNull();
  });

  it("covers a Category with its Game's square copy and srcset, and with the Feed's art otherwise", async () => {
    const categories = await get<CategoryArt[]>(api.baseUrl, '/v1/categories');
    expect(categories.map(categoryArt)).toEqual([
      { slug: 'action', thumbnailUrl: squareFeedArt('feed-only-game'), thumbnailSrcSet: null },
      {
        slug: 'puzzle',
        thumbnailUrl: `${publicUrl}/${squareKeyed}/w640.webp`,
        thumbnailSrcSet: srcSetOf(squareKeyed),
      },
    ]);
  });

  it('answers the same art in the Library', async () => {
    const call = (method: string, path: string, cookie?: string, body?: unknown) =>
      fetch(`${api.baseUrl}${path}`, {
        method,
        headers: {
          ...(body === undefined ? {} : { 'content-type': 'application/json' }),
          ...(cookie ? { cookie } : {}),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
    const cookie = await signInByEmail(call, resend, 'thumbnails@example.com');
    for (const slug of ['copied-game', 'feed-only-game']) {
      expect((await call('PUT', `/v1/library/favorites/${slug}`, cookie)).status).toBe(204);
    }

    const { favorites } = await get<{ favorites: Art[] }>(api.baseUrl, '/v1/library', cookie);

    expect(favorites.map(art)).toEqual([feedOnly, copied]);
  });

  it('answers the same art from search, similar Games and the random Game', async () => {
    expect((await get<Art[]>(api.baseUrl, '/v1/search?q=copied')).map(art)).toEqual([copied]);
    expect((await get<Art[]>(api.baseUrl, '/v1/games/feed-only-game/similar')).map(art)).toEqual([
      copied,
    ]);
    const random = art(await get<Art>(api.baseUrl, '/v1/random-game'));
    expect([copied, feedOnly]).toContainEqual(random);
  });

  it("answers the Feed's art and a null srcset everywhere without THUMBNAIL_PUBLIC_URL", async () => {
    const baseUrl = await unconfigured.getUrl();
    const games = await get<Art[]>(baseUrl, '/v1/games');
    expect(games.map(art)).toEqual([
      feedOnly,
      {
        slug: 'copied-game',
        thumbnailUrl: feedArt('copied-game'),
        thumbnailSrcSet: null,
        squareThumbnailUrl: squareFeedArt('copied-game'),
        squareThumbnailSrcSet: null,
      },
    ]);
    const detail = await get<{ shareImageUrl: string | null }>(baseUrl, '/v1/games/copied-game');
    expect(detail.shareImageUrl).toBeNull();
    const categories = await get<CategoryArt[]>(baseUrl, '/v1/categories');
    expect(categories.map(categoryArt)).toContainEqual({
      slug: 'puzzle',
      thumbnailUrl: squareFeedArt('copied-game'),
      thumbnailSrcSet: null,
    });
  });
});
