import {
  ApiError,
  type Game,
  type GameDetail,
  type ListGamesQuery,
  type SimilarGame,
} from '@wgp/api-contract';
import { cache } from 'react';
import { apiClient, loadOptional } from './api';

export const getGame = cache((slug: string): Promise<GameDetail> => apiClient().getGame(slug));

export function listSimilarGamesOrNone(slug: string, limit: number): Promise<SimilarGame[]> {
  return loadOptional('Similar games', async (api) => {
    try {
      return (await api.listSimilarGames(slug, { limit })).data;
    } catch (error) {
      if (error instanceof ApiError && error.code === 'GAME_NOT_FOUND') return [];
      throw error;
    }
  });
}

export function countGames(count: number): string {
  return `${count.toLocaleString('en-US')} ${count === 1 ? 'game' : 'games'}`;
}

export const listingPageSize = 48;
const maxListingPages = 20;
export const maxGamesPerRequest = 100;

export function listingPage(raw: string | string[] | undefined): number {
  const page = Number(raw);
  return Number.isInteger(page) && page >= 1 ? Math.min(page, maxListingPages) : 1;
}

export async function listGamePages(
  query: Omit<ListGamesQuery, 'cursor' | 'limit'>,
  pages: number,
): Promise<{ games: Game[]; more: boolean }> {
  const wanted = pages * listingPageSize;
  const games: Game[] = [];
  let cursor: string | undefined;
  do {
    const page = await apiClient().listGames({
      ...query,
      cursor,
      limit: Math.min(maxGamesPerRequest, wanted - games.length),
    });
    games.push(...page.data);
    cursor = page.meta.nextCursor ?? undefined;
  } while (cursor !== undefined && games.length < wanted);
  return { games, more: cursor !== undefined && pages < maxListingPages };
}
