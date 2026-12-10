import { applyMigrations, createPrismaClient, type PrismaClient } from '@wgp/db';
import { syncFeed } from '@wgp/worker/feed-sync';
import { PLAYGAMA, playgamaAdapter } from '@wgp/worker/playgama-source';
import playgamaSample from '@wgp/worker/playgama-sample' with { type: 'json' };
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { type StartedApi, startApi } from './start-api.js';

interface RandomGame {
  data: { slug: string; title: string; thumbnailUrl: string; featured: boolean };
}

describe('GET /v1/random-game', () => {
  let api: StartedApi;
  let prisma: PrismaClient;

  const randomGame = () => fetch(`${api.baseUrl}/v1/random-game`);

  async function randomSlugs(count: number): Promise<Set<string>> {
    const slugs = new Set<string>();
    for (let call = 0; call < count; call += 1) {
      const response = await randomGame();
      expect(response.status).toBe(200);
      slugs.add(((await response.json()) as RandomGame).data.slug);
    }
    return slugs;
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

  it('answers 404 GAME_NOT_FOUND while the Catalog is empty', async () => {
    const response = await randomGame();

    expect(response.status).toBe(404);
    expect(await response.json()).toMatchObject({ error: { code: 'GAME_NOT_FOUND' } });
  });

  describe('with Games in the Catalog', () => {
    beforeAll(async () => {
      await syncFeed(
        prisma,
        PLAYGAMA,
        playgamaAdapter(async () => playgamaSample),
      );
    });

    it('answers one active Game in the item envelope, never cached', async () => {
      const response = await randomGame();

      expect(response.status).toBe(200);
      expect(response.headers.get('cache-control')).toBe('no-store');
      const body = (await response.json()) as RandomGame;
      expect(Object.keys(body)).toEqual(['data']);
      expect(body.data).toMatchObject({
        slug: expect.any(String),
        title: expect.any(String),
        thumbnailUrl: expect.stringMatching(/^https:/),
        featured: false,
      });
    });

    it('picks a different Game across calls', async () => {
      expect((await randomSlugs(20)).size).toBeGreaterThan(1);
    });

    it('never picks a hidden Game', async () => {
      await prisma.game.updateMany({
        where: { slug: { not: 'golf-orbit' } },
        data: { status: 'hidden', hiddenReason: 'manual' },
      });

      expect(await randomSlugs(10)).toEqual(new Set(['golf-orbit']));
    });
  });
});
