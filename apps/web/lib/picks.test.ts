import type { ApiClient, Game, ListGamesQuery } from '@wgp/api-contract';
import { describe, expect, it } from 'vitest';
import { picksOrNewest } from './picks';

const game = (slug: string) => ({ slug, title: slug, thumbnailUrl: `https://art/${slug}` }) as Game;

const catalog = (featured: Game[], newest: Game[]): Pick<ApiClient, 'listGames'> => ({
  listGames: async ({ featured: onlyFeatured, limit }: ListGamesQuery = {}) => ({
    data: (onlyFeatured ? featured : newest).slice(0, limit),
    meta: { nextCursor: null },
  }),
});

describe('picks or the newest Games', () => {
  it('are our picks when there are some', async () => {
    const picks = await picksOrNewest(catalog([game('a'), game('b')], [game('c')]), 3);

    expect(picks.map(({ slug }) => slug)).toEqual(['a', 'b']);
  });

  it('fall back to the newest Games when nothing is picked', async () => {
    const picks = await picksOrNewest(catalog([], [game('c'), game('d'), game('e'), game('f')]), 3);

    expect(picks.map(({ slug }) => slug)).toEqual(['c', 'd', 'e']);
  });
});
