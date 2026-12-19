import {
  type ApiClient,
  ApiError,
  type Challenge,
  type ChallengeLine,
  type ErrorCode,
  type Game,
  type GameDetail,
  type GamesLike,
  type ListGamesQuery,
  type RankedGame,
  type ReportReason,
  type SimilarGame,
  type SwipeGame,
} from '@wgp/api-contract';
import { unstable_cache } from 'next/cache';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { readCatalogRevalidateSeconds } from './env';
import { createRoomsApiClient, type Room } from '@wgp/api-contract/rooms';
import {
  apiClient,
  cachedClientOptions,
  catalogTag,
  gameTag,
  loadOptional,
  uncachedApiClient,
} from './api';

function orNotFound<T>(read: Promise<T>, missing: ErrorCode): Promise<T> {
  return read.catch((error: unknown) => {
    if (error instanceof ApiError && error.code === missing) notFound();
    throw error;
  });
}

async function hasLeftCatalog(slug: string): Promise<boolean> {
  try {
    await uncachedApiClient().getGame(slug);
    return false;
  } catch (error) {
    if (error instanceof ApiError && error.code === 'GAME_NOT_FOUND') return true;
    throw error;
  }
}

function cachedHasLeftCatalog(slug: string): Promise<boolean> {
  return unstable_cache(hasLeftCatalog, ['game-left-catalog'], {
    revalidate: readCatalogRevalidateSeconds(process.env.CATALOG_REVALIDATE_SECONDS),
    tags: [catalogTag, gameTag(slug)],
  })(slug).catch(() => false);
}

function gameApi(slug: string): (signal?: AbortSignal) => ApiClient {
  return (signal) => apiClient(signal, [gameTag(slug)]);
}

async function unlessLeftCatalog<T>(slug: string, read: Promise<T>): Promise<T | null> {
  try {
    const found = await read;
    return (await cachedHasLeftCatalog(slug)) ? null : found;
  } catch (error) {
    if (error instanceof ApiError && error.code === 'GAME_NOT_FOUND') return null;
    throw error;
  }
}

const findGame = cache((slug: string): Promise<GameDetail | null> =>
  unlessLeftCatalog(slug, gameApi(slug)().getGame(slug)),
);

const findGamesLike = cache((slug: string): Promise<GamesLike | null> =>
  unlessLeftCatalog(slug, gameApi(slug)().getGamesLike(slug)),
);

export async function getGamesLikeOrNotFound(slug: string): Promise<GamesLike> {
  return (await findGamesLike(slug)) ?? notFound();
}

export function isGamesLikeMissing(slug: string): Promise<boolean> {
  return findGamesLike(slug).then(
    (gamesLike) => gamesLike === null,
    () => false,
  );
}

export async function getGameOrNotFound(slug: string): Promise<GameDetail> {
  return (await findGame(slug)) ?? notFound();
}

export const getChallengeOrNotFound = cache((code: string): Promise<Challenge> =>
  orNotFound(apiClient().getChallenge(code), 'CHALLENGE_NOT_FOUND'),
);

export const getRoomOrNotFound = cache((code: string): Promise<Room> =>
  orNotFound(createRoomsApiClient(cachedClientOptions()).getRoom(code), 'ROOM_NOT_FOUND'),
);

export const listChallengeLinesOrNone = cache((): Promise<ChallengeLine[]> =>
  loadOptional('Challenge lines', (api) => api.listChallengeLines()),
);

export function isGameMissing(slug: string): Promise<boolean> {
  return findGame(slug).then(
    (game) => game === null,
    () => false,
  );
}

export const listReportReasonsOrNone = cache((): Promise<ReportReason[]> =>
  loadOptional('Report reasons', (api) => api.listReportReasons()),
);

export function listSimilarGamesOrNone(slug: string, limit: number): Promise<SimilarGame[]> {
  return loadOptional(
    'Similar games',
    async (api) => {
      try {
        return (await api.listSimilarGames(slug, { limit })).data;
      } catch (error) {
        if (error instanceof ApiError && error.code === 'GAME_NOT_FOUND') return [];
        throw error;
      }
    },
    gameApi(slug),
  );
}

export async function listPicksOrNone(limit: number): Promise<Game[]> {
  const [featured, newest] = await Promise.all([
    loadOptional('Our picks', async (api) => (await api.listGames({ featured: true, limit })).data),
    loadOptional('The newest Games', async (api) => (await api.listGames({ limit })).data),
  ]);
  return featured.length > 0 ? featured : newest;
}

export function searchGamesOrNone(words: string, limit: number): Promise<Game[]> {
  if (!words) return Promise.resolve([]);
  return loadOptional(
    'Close matches',
    async (api) => (await api.searchGames({ q: words, limit })).data,
    uncachedApiClient,
  );
}

export async function randomGameOrNone(): Promise<Game | undefined> {
  return (
    await loadOptional(
      'A random Game',
      async (api) => [await api.getRandomGame()],
      uncachedApiClient,
    )
  )[0];
}

export function countGames(count: number): string {
  return `${count.toLocaleString('en-US')} ${count === 1 ? 'game' : 'games'}`;
}

export function countPlays(plays: number): string {
  return `${plays.toLocaleString('en-US')} ${plays === 1 ? 'play' : 'plays'}`;
}

export async function listRankingsOrNone(
  limit: number,
): Promise<{ trending: RankedGame[]; popular: RankedGame[] }> {
  const [trending, popular] = await Promise.all([
    loadOptional('Trending', async (api) => (await api.listTrendingGames({ limit })).data),
    loadOptional('Popular this week', async (api) => (await api.listPopularGames({ limit })).data),
  ]);
  return { trending, popular };
}

export async function listSwipeFeedOrUnavailable(): Promise<SwipeGame[] | undefined> {
  return (
    await loadOptional('The swipe feed', async (api) => [(await api.listSwipeFeed()).data])
  )[0];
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
