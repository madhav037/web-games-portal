import type { Game, GameDetail, ListGamesQuery, SimilarGame } from '@wgp/api-contract';
import { cache } from 'react';
import { apiClient } from './api';

const similarTimeoutMs = 3000;

export const getGame = cache((slug: string): Promise<GameDetail> => apiClient().getGame(slug));

export async function listSimilarGamesOrNone(slug: string, limit: number): Promise<SimilarGame[]> {
  try {
    const { data } = await apiClient(AbortSignal.timeout(similarTimeoutMs)).listSimilarGames(slug, {
      limit,
    });
    return data;
  } catch (error) {
    console.error('Similar games unavailable, showing the Game page without them', error);
    return [];
  }
}

export function countGames(count: number): string {
  return `${count.toLocaleString('en-US')} ${count === 1 ? 'game' : 'games'}`;
}

export const listingPageSize = 48;
const maxListingPages = 20;
const maxGamesPerRequest = 100;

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
  return { games, more: cursor !== undefined };
}
