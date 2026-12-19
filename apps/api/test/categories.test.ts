import { applyMigrations, createPrismaClient, type PrismaClient } from '@wgp/db';
import { syncFeed } from '@wgp/worker/feed-sync';
import { PLAYGAMA, playgamaAdapter } from '@wgp/worker/playgama-source';
import playgamaSample from '@wgp/worker/playgama-sample' with { type: 'json' };
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { type StartedApi, startApi } from './start-api.js';

interface CategoryList {
  data: { slug: string; name: string; gameCount: number; thumbnailUrl: string | null }[];
  meta: { nextCursor: string | null };
}

interface Contract {
  paths: Record<string, { get?: { responses: Record<string, unknown> } }>;
  components: {
    schemas: Record<string, { properties?: Record<string, unknown>; enum?: string[] }>;
  };
}

const contract = JSON.parse(
  readFileSync(new URL('../../../packages/api-contract/openapi.json', import.meta.url), 'utf8'),
) as Contract;

const namesInOrder = [
  '2 Player & Multiplayer',
  'Action',
  'Adventure',
  'Animals',
  'Arcade',
  'Board & Card',
  'Cooking',
  'Dress-up & Makeover',
  'Idle & Clicker',
  'Platformer & Obby',
  'Puzzle',
  'Racing & Driving',
  'Shooting',
  'Simulation',
  'Sports',
  'Strategy',
  'Word & Quiz',
];

describe('GET /v1/categories', () => {
  let api: StartedApi;
  let prisma: PrismaClient;

  async function listCategories(): Promise<{ response: Response; body: CategoryList }> {
    const response = await fetch(`${api.baseUrl}/v1/categories`);
    return { response, body: (await response.json()) as CategoryList };
  }

  beforeAll(async () => {
    api = await startApi();
    const databaseUrl = api.postgres.getConnectionUri();
    applyMigrations(databaseUrl);
    prisma = createPrismaClient(databaseUrl);
  });

  afterAll(async () => {
    await prisma?.$disconnect();
    await api?.stop();
  });

  it('returns an empty list when no Category exists yet', async () => {
    const { response, body } = await listCategories();

    expect(response.status).toBe(200);
    expect(body).toEqual({ data: [], meta: { nextCursor: null } });
  });

  describe('once a feed sync has created the Categories', () => {
    beforeAll(async () => {
      await syncFeed(
        prisma,
        PLAYGAMA,
        playgamaAdapter(async () => playgamaSample),
      );
    });

    it('returns every Category, sorted by name, with no next cursor', async () => {
      const { response, body } = await listCategories();

      expect(response.status).toBe(200);
      expect(response.headers.get('cache-control')).toBe(
        'public, max-age=60, s-maxage=300, stale-while-revalidate=86400',
      );
      expect(body.data.map((category) => category.name)).toEqual(namesInOrder);
      expect(body.data).toContainEqual(
        expect.objectContaining({ slug: 'word-quiz', name: 'Word & Quiz' }),
      );
      expect(body.meta).toEqual({ nextCursor: null });
    });

    it('matches the OpenAPI contract', async () => {
      const { body } = await listCategories();
      const { schemas } = contract.components;

      expect(contract.paths['/v1/categories']?.get?.responses['200']).toEqual({
        description: expect.any(String),
        content: { 'application/json': { schema: { $ref: '#/components/schemas/CategoryList' } } },
      });
      expect(Object.keys(body).sort()).toEqual(
        Object.keys(schemas.CategoryList?.properties ?? {}).sort(),
      );
      for (const category of body.data) {
        expect(Object.keys(category).sort()).toEqual(
          Object.keys(schemas.CategorySummary?.properties ?? {}).sort(),
        );
        expect(schemas.CategorySlug?.enum).toContain(category.slug);
      }
    });

    it('counts each Category�s active Games and covers it with its most specific Game�s art', async () => {
      await prisma.game.update({
        where: { slug: 'mahjong-lines' },
        data: { status: 'hidden', hiddenReason: 'manual' },
      });
      const sports = await prisma.game.findUniqueOrThrow({ where: { slug: 'golf-orbit' } });

      const { body } = await listCategories();
      const bySlug = new Map(body.data.map((category) => [category.slug, category]));

      expect(bySlug.get('sports')).toEqual({
        slug: 'sports',
        name: 'Sports',
        gameCount: 1,
        thumbnailUrl: sports.squareThumbnailUrl ?? sports.thumbnailUrl,
        thumbnailSrcSet: null,
      });
      expect(bySlug.get('puzzle')?.gameCount).toBe(6);
      const puzzleOnly = await prisma.game.findMany({
        where: { categories: { every: { category: { slug: 'puzzle' } } }, status: 'active' },
        select: { thumbnailUrl: true, squareThumbnailUrl: true },
      });
      expect(puzzleOnly.length).toBeGreaterThan(0);
      expect(puzzleOnly.map((game) => game.squareThumbnailUrl ?? game.thumbnailUrl)).toContain(
        bySlug.get('puzzle')?.thumbnailUrl,
      );
      expect(bySlug.get('cooking')).toEqual({
        slug: 'cooking',
        name: 'Cooking',
        gameCount: 0,
        thumbnailUrl: null,
        thumbnailSrcSet: null,
      });
    });

    it('leaves out a Category whose slug the contract does not know', async () => {
      await prisma.category.create({ data: { slug: 'retired-category', name: 'Retired' } });

      const { body } = await listCategories();

      expect(body.data.map((category) => category.name)).toEqual(namesInOrder);
    });
  });
});
