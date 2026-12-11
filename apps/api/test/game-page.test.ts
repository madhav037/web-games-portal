import { applyMigrations, createPrismaClient, type PrismaClient } from '@wgp/db';
import { syncFeed } from '@wgp/worker/feed-sync';
import { PLAYGAMA, playgamaAdapter } from '@wgp/worker/playgama-source';
import playgamaSample from '@wgp/worker/playgama-sample' with { type: 'json' };
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { type StartedApi, startApi } from './start-api.js';

const catalogCacheControl = 'public, max-age=60, s-maxage=300, stale-while-revalidate=86400';

interface Category {
  slug: string;
  name: string;
}

interface SimilarGame {
  slug: string;
  title: string;
  embedUrl: string;
  thumbnailUrl: string;
  publishedAt: string;
  category: Category | null;
}

interface SimilarList {
  data: SimilarGame[];
  meta: { nextCursor: string | null };
}

describe('the Game page data over HTTP', () => {
  let api: StartedApi;
  let prisma: PrismaClient;

  async function similar(slug: string, query = ''): Promise<SimilarList> {
    const response = await fetch(`${api.baseUrl}/v1/games/${slug}/similar${query}`);
    expect(response.status).toBe(200);
    return (await response.json()) as SimilarList;
  }

  beforeAll(async () => {
    api = await startApi();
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
    const feed = await prisma.feed.findUniqueOrThrow({ where: { name: PLAYGAMA } });
    await prisma.game.create({
      data: {
        feedId: feed.id,
        feedGameId: 'bare',
        slug: 'bare-game',
        title: 'Bare Game',
        embedUrl: 'https://playgama.com/export/game/bare-game',
        thumbnailUrl: 'https://static.playgama.com/bare.png',
        publishedAt: new Date(Date.UTC(2020, 0, 1)),
      },
    });
  });

  afterAll(async () => {
    await prisma?.$disconnect();
    await api?.stop();
  });

  describe('GET /v1/games/:slug', () => {
    it('returns the details the page shows, with Categories most specific first', async () => {
      const response = await fetch(`${api.baseUrl}/v1/games/golf-orbit`);

      expect(response.status).toBe(200);
      expect(response.headers.get('cache-control')).toBe(catalogCacheControl);
      const { data } = (await response.json()) as { data: Record<string, unknown> };
      expect(data).toEqual({
        slug: 'golf-orbit',
        title: 'Golf Orbit',
        embedUrl: 'https://playgama.com/export/game/golf-orbit',
        thumbnailUrl: expect.stringContaining('golf-orbit'),
        thumbnailSrcSet: null,
        squareThumbnailUrl: expect.stringContaining('/icon/'),
        squareThumbnailSrcSet: null,
        shareImageUrl: null,
        publishedAt: expect.any(String),
        updatedAt: expect.any(String),
        description: expect.stringContaining('golf'),
        howToPlay: expect.stringContaining('shot'),
        orientation: 'landscape',
        playsOnPhone: true,
        playsOnPc: true,
        hasInGamePurchases: false,
        featured: false,
        categories: [
          { slug: 'sports', name: 'Sports' },
          { slug: 'arcade', name: 'Arcade' },
        ],
        likedPercent: null,
        hasGamesLikePage: false,
      });
    });

    it('returns null details and no Categories when the Feed sent none', async () => {
      const response = await fetch(`${api.baseUrl}/v1/games/bare-game`);

      expect(await response.json()).toMatchObject({
        data: { description: null, howToPlay: null, orientation: null, categories: [] },
      });
    });
  });

  describe('GET /v1/games/:slug/similar', () => {
    it('ranks active Games by shared Categories and Tags, never the Game itself', async () => {
      const { data, meta } = await similar('solitaire-the-collection');

      expect(meta).toEqual({ nextCursor: null });
      const slugs = data.map((game) => game.slug);
      expect(slugs).not.toContain('solitaire-the-collection');
      expect(slugs).not.toContain('sudoku-online');
      expect(slugs.slice(0, 2).sort()).toEqual(['mahjong-lines', 'tile-valley']);
      expect(slugs.indexOf('backgammon')).toBeLessThan(slugs.indexOf('golf-orbit'));
      expect(slugs.indexOf('mahjong-lines')).toBeLessThan(slugs.indexOf('backgammon'));
      expect(slugs.indexOf('backgammon')).toBeLessThan(slugs.indexOf('nuts-puzzle-sort-by-color'));
    });

    it('gives each Game its most specific Category for the badge', async () => {
      const { data } = await similar('backgammon');

      expect(data.find((game) => game.slug === 'golf-orbit')?.category).toEqual({
        slug: 'sports',
        name: 'Sports',
      });
      expect(data.find((game) => game.slug === 'bare-game')?.category).toBeNull();
      expect(Object.keys(data[0] ?? {}).sort()).toEqual([
        'category',
        'embedUrl',
        'featured',
        'publishedAt',
        'slug',
        'squareThumbnailSrcSet',
        'squareThumbnailUrl',
        'thumbnailSrcSet',
        'thumbnailUrl',
        'title',
        'updatedAt',
      ]);
    });

    it('still fills the list with the newest Games when nothing is shared', async () => {
      const { data } = await similar('bare-game', '?limit=48');

      const newestFirst = await prisma.game.findMany({
        where: { status: 'active', slug: { not: 'bare-game' } },
        orderBy: [{ publishedAt: 'desc' }, { id: 'desc' }],
        select: { slug: true },
      });
      expect(data.map((game) => game.slug)).toEqual(newestFirst.map(({ slug }) => slug));
    });

    it('returns every other active Game when fewer than the default 12 exist, and honours a smaller limit', async () => {
      expect((await similar('golf-orbit')).data).toHaveLength(9);
      expect((await similar('golf-orbit', '?limit=3')).data).toHaveLength(3);
    });

    it.each(['0', '49', 'abc'])('rejects limit=%s as VALIDATION_FAILED', async (limit) => {
      const response = await fetch(`${api.baseUrl}/v1/games/golf-orbit/similar?limit=${limit}`);

      expect(response.status).toBe(400);
      expect(await response.json()).toMatchObject({ error: { code: 'VALIDATION_FAILED' } });
    });

    it.each(['no-such-game', 'sudoku-online'])(
      'returns 404 GAME_NOT_FOUND for %s',
      async (slug) => {
        const response = await fetch(`${api.baseUrl}/v1/games/${slug}/similar`);

        expect(response.status).toBe(404);
        expect(await response.json()).toMatchObject({ error: { code: 'GAME_NOT_FOUND' } });
      },
    );
  });
});
