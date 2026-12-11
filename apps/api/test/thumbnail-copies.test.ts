import type { INestApplication } from '@nestjs/common';
import { applyMigrations, createPrismaClient, type PrismaClient } from '@wgp/db';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { type StartedApi, startApi, testEnv } from './start-api.js';

const publicUrl = 'http://127.0.0.1:3007/thumbnails';
const keyed = 'thumbnails/v1/copied-game/0123456789abcdef';
const feedArt = (slug: string) => `https://static.playgama.com/p-img/${slug}/big.png?width=448`;
const ourSrcSet = [160, 320, 480, 640, 960, 1280]
  .map((width) => `${publicUrl}/${keyed}/w${width}.webp ${width}w`)
  .join(', ');

interface Art {
  slug: string;
  thumbnailUrl: string;
  thumbnailSrcSet: string | null;
}

describe('Thumbnail copies over HTTP', () => {
  let api: StartedApi;
  let unconfigured: INestApplication;
  let prisma: PrismaClient;

  async function get<T>(baseUrl: string, path: string): Promise<T> {
    const response = await fetch(`${baseUrl}${path}`);
    expect(response.status).toBe(200);
    return ((await response.json()) as { data: T }).data;
  }

  const art = ({ slug, thumbnailUrl, thumbnailSrcSet }: Art) => ({
    slug,
    thumbnailUrl,
    thumbnailSrcSet,
  });

  beforeAll(async () => {
    api = await startApi([], { env: { THUMBNAIL_PUBLIC_URL: `${publicUrl}/` } });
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
        publishedAt: new Date(Date.UTC(2026, 11, 1) + index),
      })),
    });
    unconfigured = await createApp(
      testEnv(databaseUrl, api.redis.getConnectionUrl(), { THUMBNAIL_PUBLIC_URL: '' }),
    );
    await unconfigured.listen(0);
  });

  afterAll(async () => {
    await unconfigured?.close();
    await prisma?.$disconnect();
    await api?.stop();
  });

  const copied = {
    slug: 'copied-game',
    thumbnailUrl: `${publicUrl}/${keyed}/w640.webp`,
    thumbnailSrcSet: ourSrcSet,
  };
  const feedOnly = {
    slug: 'feed-only-game',
    thumbnailUrl: feedArt('feed-only-game'),
    thumbnailSrcSet: null,
  };

  it('answers our 640 px copy and a six-width srcset for a Game with a copy, and the Feed art otherwise', async () => {
    const games = await get<Art[]>(api.baseUrl, '/v1/games');
    expect(games.map(art)).toEqual([feedOnly, copied]);
    expect(art(await get<Art>(api.baseUrl, '/v1/games/copied-game'))).toEqual(copied);
    expect(art(await get<Art>(api.baseUrl, '/v1/games/feed-only-game'))).toEqual(feedOnly);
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
      { slug: 'copied-game', thumbnailUrl: feedArt('copied-game'), thumbnailSrcSet: null },
    ]);
  });
});
