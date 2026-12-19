import createClient, { type ClientOptions } from 'openapi-fetch';
import type { components, paths } from './generated/schema.js';

type Schemas = components['schemas'];

export type Game = Schemas['Game'];
export type GameDetail = Schemas['GameDetail'];
export type SimilarGame = Schemas['SimilarGame'];
export type GamesLike = Schemas['GamesLike'];
export type GamesLikeItem = Schemas['GamesLikeItem'];
export type GamesLikePage = Schemas['GamesLikePage'];
export type GameOrientation = Schemas['GameOrientation'];
export type Category = Schemas['Category'];
export type CategorySummary = Schemas['CategorySummary'];
export type Tag = Schemas['Tag'];
export type CategorySlug = Schemas['CategorySlug'];
export type ErrorCode = Schemas['ErrorCode'];
export type Challenge = Schemas['Challenge'];
export type ChallengeLine = Schemas['ChallengeLine'];
export type ChallengeLineKey = Schemas['ChallengeLineKey'];
export type CreateChallenge = Schemas['CreateChallenge'];
export type CreatedChallenge = Schemas['CreatedChallenge'];
export type Room = Schemas['Room'];
export type CreatedRoom = Schemas['CreatedRoom'];
export type RoomStatus = Schemas['RoomStatus'];
export type RoomMember = Schemas['RoomMember'];
export type RequestEmailLink = Schemas['RequestEmailLink'];
export type ConfirmEmailLink = Schemas['ConfirmEmailLink'];
export type Me = Schemas['Me'];
export type Library = Schemas['Library'];
export type MergeLibrary = Schemas['MergeLibrary'];
export type OwnRating = Schemas['OwnRating'];
export type RatingValue = OwnRating['value'];
export type PlayEvent = Schemas['PlayEvent'];
export type PlayEventBatch = Schemas['PlayEventBatch'];
export type CreateReport = Schemas['CreateReport'];
export type ReportReason = Schemas['ReportReason'];
export type ReportReasonKey = Schemas['ReportReasonKey'];
export type ListGamesQuery = NonNullable<paths['/v1/games']['get']['parameters']['query']>;
export type ListTagsQuery = NonNullable<paths['/v1/tags']['get']['parameters']['query']>;
export type ListGamesLikePagesQuery = NonNullable<
  paths['/v1/games-like']['get']['parameters']['query']
>;
export type SearchGamesQuery = paths['/v1/search']['get']['parameters']['query'];
export type SimilarGamesQuery = NonNullable<
  paths['/v1/games/{slug}/similar']['get']['parameters']['query']
>;

export type RankedGame = Schemas['RankedGame'];
export type RankingQuery = NonNullable<paths['/v1/popular-games']['get']['parameters']['query']>;

export const playEventsPath = '/v1/events' satisfies keyof paths;

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: ErrorCode,
    readonly requestId: string,
    message: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

function isErrorResponse(value: unknown): value is Schemas['ErrorResponse'] {
  return (
    typeof value === 'object' &&
    value !== null &&
    'error' in value &&
    typeof value.error === 'object' &&
    value.error !== null &&
    'code' in value.error
  );
}

function toApiError(error: unknown, response: Response): ApiError {
  const body = isErrorResponse(error) ? error.error : undefined;
  return new ApiError(
    response.status,
    body?.code ?? 'INTERNAL_ERROR',
    body?.requestId ?? response.headers.get('x-request-id') ?? '',
    body?.message ?? `API responded with ${response.status}`,
  );
}

export function unwrap<T>({
  data,
  error,
  response,
}: {
  data?: T;
  error?: unknown;
  response: Response;
}): T {
  if (data === undefined) throw toApiError(error, response);
  return data;
}

function expectOk({ error, response }: { error?: unknown; response: Response }): void {
  if (!response.ok) throw toApiError(error, response);
}

export function createApiClient(options: ClientOptions) {
  const client = createClient<paths>(options);
  return {
    async listGames(query: ListGamesQuery = {}): Promise<Schemas['GameList']> {
      return unwrap(await client.GET('/v1/games', { params: { query } }));
    },
    async listCategories(): Promise<Schemas['CategoryList']> {
      return unwrap(await client.GET('/v1/categories'));
    },
    async getCatalogSummary(): Promise<Schemas['CatalogSummary']> {
      return unwrap(await client.GET('/v1/catalog')).data;
    },
    async searchGames(query: SearchGamesQuery): Promise<Schemas['GameList']> {
      return unwrap(await client.GET('/v1/search', { params: { query } }));
    },
    async listTags(query: ListTagsQuery = {}): Promise<Schemas['TagList']> {
      return unwrap(await client.GET('/v1/tags', { params: { query } }));
    },
    async getTag(slug: string): Promise<Tag> {
      return unwrap(await client.GET('/v1/tags/{slug}', { params: { path: { slug } } })).data;
    },
    async getTodaysPick(): Promise<GameDetail> {
      return unwrap(await client.GET('/v1/todays-pick')).data;
    },
    async getRandomGame(): Promise<Game> {
      return unwrap(await client.GET('/v1/random-game')).data;
    },
    async getGame(slug: string): Promise<GameDetail> {
      return unwrap(await client.GET('/v1/games/{slug}', { params: { path: { slug } } })).data;
    },
    async listSimilarGames(
      slug: string,
      query: SimilarGamesQuery = {},
    ): Promise<Schemas['SimilarGameList']> {
      return unwrap(
        await client.GET('/v1/games/{slug}/similar', { params: { path: { slug }, query } }),
      );
    },
    async getGamesLike(slug: string): Promise<GamesLike> {
      return unwrap(await client.GET('/v1/games/{slug}/games-like', { params: { path: { slug } } }))
        .data;
    },
    async listGamesLikePages(
      query: ListGamesLikePagesQuery = {},
    ): Promise<Schemas['GamesLikePageList']> {
      return unwrap(await client.GET('/v1/games-like', { params: { query } }));
    },
    async listPopularGames(query: RankingQuery = {}): Promise<Schemas['RankedGameList']> {
      return unwrap(await client.GET('/v1/popular-games', { params: { query } }));
    },
    async listTrendingGames(query: RankingQuery = {}): Promise<Schemas['RankedGameList']> {
      return unwrap(await client.GET('/v1/trending-games', { params: { query } }));
    },
    async createChallenge(body: CreateChallenge): Promise<CreatedChallenge> {
      return unwrap(await client.POST('/v1/challenges', { body })).data;
    },
    async listChallengeLines(): Promise<ChallengeLine[]> {
      return unwrap(await client.GET('/v1/challenges/lines')).data;
    },
    async getChallenge(code: string): Promise<Challenge> {
      return unwrap(await client.GET('/v1/challenges/{code}', { params: { path: { code } } })).data;
    },
    async countChallengeOpen(code: string): Promise<void> {
      expectOk(await client.POST('/v1/challenges/{code}/opens', { params: { path: { code } } }));
    },
    async createRoom(gameSlug: string): Promise<CreatedRoom> {
      return unwrap(await client.POST('/v1/rooms', { body: { gameSlug } })).data;
    },
    async getRoom(code: string): Promise<Room> {
      return unwrap(await client.GET('/v1/rooms/{code}', { params: { path: { code } } })).data;
    },
    async getRoomStatus(code: string): Promise<RoomStatus> {
      return unwrap(await client.GET('/v1/rooms/{code}/me', { params: { path: { code } } })).data;
    },
    async joinRoom(code: string): Promise<RoomStatus> {
      return unwrap(await client.POST('/v1/rooms/{code}/members', { params: { path: { code } } }))
        .data;
    },
    async setChatName(chatName: string): Promise<void> {
      expectOk(await client.PUT('/v1/me/chat-name', { body: { chatName } }));
    },
    async requestEmailLink(body: RequestEmailLink): Promise<void> {
      expectOk(await client.POST('/v1/auth/email-link', { body }));
    },
    async confirmEmailLink(body: ConfirmEmailLink): Promise<void> {
      expectOk(await client.POST('/v1/auth/email-link/confirm', { body }));
    },
    async signOut(): Promise<void> {
      expectOk(await client.POST('/v1/auth/sign-out'));
    },
    async signOutEverywhere(): Promise<void> {
      expectOk(await client.POST('/v1/auth/sign-out-everywhere'));
    },
    async deleteAccount(): Promise<void> {
      expectOk(await client.DELETE('/v1/me'));
    },
    async getMe(): Promise<Me> {
      return unwrap(await client.GET('/v1/me')).data;
    },
    async getLibrary(): Promise<Library> {
      return unwrap(await client.GET('/v1/library')).data;
    },
    async addFavorite(slug: string): Promise<void> {
      expectOk(await client.PUT('/v1/library/favorites/{slug}', { params: { path: { slug } } }));
    },
    async removeFavorite(slug: string): Promise<void> {
      expectOk(await client.DELETE('/v1/library/favorites/{slug}', { params: { path: { slug } } }));
    },
    async markPlayed(slug: string): Promise<void> {
      expectOk(await client.PUT('/v1/library/history/{slug}', { params: { path: { slug } } }));
    },
    async mergeLibrary(body: MergeLibrary): Promise<Library> {
      return unwrap(await client.POST('/v1/library/merge', { body })).data;
    },
    async rateGame(slug: string, value: RatingValue): Promise<void> {
      expectOk(
        await client.PUT('/v1/ratings/{slug}', { params: { path: { slug } }, body: { value } }),
      );
    },
    async unrateGame(slug: string): Promise<void> {
      expectOk(await client.DELETE('/v1/ratings/{slug}', { params: { path: { slug } } }));
    },
    async getOwnRatings(slugs: string[]): Promise<OwnRating[]> {
      return unwrap(
        await client.GET('/v1/me/ratings', { params: { query: { slugs: slugs.join(',') } } }),
      ).data;
    },
    async createReport(body: CreateReport): Promise<void> {
      const { error, response } = await client.POST('/v1/reports', { body });
      if (!response.ok) throw toApiError(error, response);
    },
    async listReportReasons(): Promise<ReportReason[]> {
      return unwrap(await client.GET('/v1/reports/reasons')).data;
    },
  };
}

export type ApiClient = ReturnType<typeof createApiClient>;
