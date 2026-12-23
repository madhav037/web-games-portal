import { applyMigrations, createPrismaClient, type PrismaClient } from '@wgp/db';
import { syncFeed } from '@wgp/worker/feed-sync';
import { PLAYGAMA, playgamaAdapter } from '@wgp/worker/playgama-source';
import playgamaSample from '@wgp/worker/playgama-sample' with { type: 'json' };
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { type StartedApi, startApi } from './start-api.js';

interface Found {
  data: { slug: string; title: string; featured: boolean }[];
  meta: { nextCursor: string | null };
}

describe('GET /v1/search', () => {
  let api: StartedApi;
  let prisma: PrismaClient;

  async function search(query: string): Promise<Found> {
    const response = await fetch(`${api.baseUrl}/v1/search?${query}`);
    expect(response.status).toBe(200);
    return (await response.json()) as Found;
  }

  const slugsFor = async (q: string) =>
    (await search(`q=${encodeURIComponent(q)}`)).data.map((game) => game.slug);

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
  });

  afterAll(async () => {
    await prisma?.$disconnect();
    await api?.stop();
  });

  it('finds a Game by a word of its title, in the list envelope with no next cursor', async () => {
    const response = await fetch(`${api.baseUrl}/v1/search?q=solitaire`);

    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe(
      'public, max-age=60, s-maxage=300, stale-while-revalidate=86400',
    );
    const body = (await response.json()) as Found;
    expect(body.data[0]).toMatchObject({ slug: 'solitaire-the-collection', featured: false });
    expect(body.meta).toEqual({ nextCursor: null });
  });

  it.each([
    ['the start of a word', 'mahj', 'mahjong-lines'],
    ['a missing letter', 'solitare', 'solitaire-the-collection'],
    ['a dropped double letter', 'backgamon', 'backgammon'],
    ['capitals and spaces', '  Golf ORBIT ', 'golf-orbit'],
  ])('finds a Game from %s', async (_case, q, slug) => {
    expect((await slugsFor(q))[0]).toBe(slug);
  });

  it('finds a Game by a word only its description has', async () => {
    expect(await slugsFor('screws')).toEqual(['nuts-puzzle-sort-by-color']);
  });

  it('ranks title matches above description matches', async () => {
    const slugs = await slugsFor('mahjong');

    expect(slugs[0]).toBe('mahjong-lines');
    expect(slugs).toContain('tile-valley');
  });

  it('never returns a hidden Game', async () => {
    expect(await slugsFor('sudoku')).not.toContain('sudoku-online');
  });

  it('ignores a null character in the words', async () => {
    expect((await slugsFor('golf\u0000'))[0]).toBe('golf-orbit');
  });

  it('returns an empty list when nothing matches', async () => {
    expect(await slugsFor('zzzzqqqq')).toEqual([]);
  });

  describe('when no Game matches every word', () => {
    it('finds the Games matching any word, title matches on the first word first', async () => {
      const slugs = await slugsFor('chess puzzle 3d');

      expect(slugs[0]).toBe('master-chess');
      expect(slugs).toContain('nuts-puzzle-sort-by-color');
    });

    it('lets the word order decide between two title matches', async () => {
      const slugs = await slugsFor('puzzle chess 3d');

      expect(slugs.indexOf('nuts-puzzle-sort-by-color')).toBeLessThan(
        slugs.indexOf('master-chess'),
      );
    });

    it('lets an earlier title word outweigh two later ones', async () => {
      expect((await slugsFor('chess sort color zzz'))[0]).toBe('master-chess');
    });

    it('answers a long run of words instead of failing', async () => {
      const words = ['chess', 'puzzle', ...Array.from({ length: 44 }, () => 'a')].join(' ');

      expect((await slugsFor(words))[0]).toBe('master-chess');
    });

    it('still never returns a hidden Game', async () => {
      const slugs = await slugsFor('sudoku chess 3d');

      expect(slugs).toContain('master-chess');
      expect(slugs).not.toContain('sudoku-online');
    });
  });

  it('returns each Game with its square art and last change time', async () => {
    const { data } = await search('q=golf');

    expect(data[0]).toMatchObject({
      slug: 'golf-orbit',
      squareThumbnailUrl: expect.stringMatching(/\/icon\//),
      updatedAt: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/),
    });
  });

  it('returns at most limit Games', async () => {
    const { data } = await search('q=game&limit=2');

    expect(data).toHaveLength(2);
  });

  it.each([
    ['no q', ''],
    ['a blank q', 'q=%20%20'],
    ['a q of only null characters', 'q=%00%00'],
    ['a q over 100 characters', `q=${'a'.repeat(101)}`],
    ['limit=49', 'q=golf&limit=49'],
  ])('rejects %s as VALIDATION_FAILED', async (_case, query) => {
    const response = await fetch(`${api.baseUrl}/v1/search?${query}`);

    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ error: { code: 'VALIDATION_FAILED' } });
  });
});
