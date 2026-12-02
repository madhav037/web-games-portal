import createClient, { type ClientOptions } from 'openapi-fetch';
import type { components, paths } from './generated/schema.js';

type Schemas = components['schemas'];

export type Game = Schemas['Game'];
export type Category = Schemas['Category'];
export type CategorySlug = Schemas['CategorySlug'];
export type ErrorCode = Schemas['ErrorCode'];
export type ListGamesQuery = NonNullable<paths['/v1/games']['get']['parameters']['query']>;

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

function unwrap<T>({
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

export function createApiClient(options: ClientOptions) {
  const client = createClient<paths>(options);
  return {
    async listGames(query: ListGamesQuery = {}): Promise<Schemas['GameList']> {
      return unwrap(await client.GET('/v1/games', { params: { query } }));
    },
    async listCategories(): Promise<Schemas['CategoryList']> {
      return unwrap(await client.GET('/v1/categories'));
    },
    async getGame(slug: string): Promise<Game> {
      return unwrap(await client.GET('/v1/games/{slug}', { params: { path: { slug } } })).data;
    },
  };
}

export type ApiClient = ReturnType<typeof createApiClient>;
