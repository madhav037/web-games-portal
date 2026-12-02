import { ApiError, type GameDetail, type SimilarGame } from '@wgp/api-contract';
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
