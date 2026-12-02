import type { GameDetail, SimilarGame } from '@wgp/api-contract';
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
