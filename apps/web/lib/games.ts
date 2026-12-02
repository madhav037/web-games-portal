import type { GameDetail, SimilarGame } from '@wgp/api-contract';
import { cache } from 'react';
import { apiClient, loadOptional } from './api';

export const getGame = cache((slug: string): Promise<GameDetail> => apiClient().getGame(slug));

export function listSimilarGamesOrNone(slug: string, limit: number): Promise<SimilarGame[]> {
  return loadOptional(
    'Similar games',
    async (api) => (await api.listSimilarGames(slug, { limit })).data,
  );
}
