import type { ApiClient, Game } from '@wgp/api-contract';

export async function picksOrNewest(
  api: Pick<ApiClient, 'listGames'>,
  limit: number,
): Promise<Game[]> {
  const [featured, newest] = await Promise.all([
    api.listGames({ featured: true, limit }),
    api.listGames({ limit }),
  ]);
  return featured.data.length > 0 ? featured.data : newest.data;
}
