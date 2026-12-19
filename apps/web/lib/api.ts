import { type ApiClient, createApiClient } from '@wgp/api-contract';
import { readApiBaseUrl, readCatalogRevalidateSeconds } from './env';

const defaultTimeoutMs = 5000;
const optionalTimeoutMs = 3000;

export const catalogTag = 'catalog';

export function gameTag(slug: string): string {
  return `game:${slug}`;
}

export function cachedClientOptions(
  signal = AbortSignal.timeout(defaultTimeoutMs),
  tags: string[] = [],
) {
  const revalidate = readCatalogRevalidateSeconds(process.env.CATALOG_REVALIDATE_SECONDS);
  return {
    baseUrl: readApiBaseUrl(process.env.API_BASE_URL),
    signal,
    // shortcut: during an outage each stale read retries in the background with no back-off (about 11 calls per home view), fine at Month 1 traffic, add a back-off or circuit breaker when traffic grows or the hosting decision (T9/T16) lands
    fetch: (request: Request) =>
      fetch(request, { next: { revalidate, tags: [catalogTag, ...tags] } }),
  };
}

export function apiClient(signal?: AbortSignal, tags: string[] = []): ApiClient {
  return createApiClient(cachedClientOptions(signal, tags));
}

export function uncachedApiClient(signal = AbortSignal.timeout(defaultTimeoutMs)): ApiClient {
  return createApiClient({ baseUrl: readApiBaseUrl(process.env.API_BASE_URL), signal });
}

export async function loadOptional<T>(
  what: string,
  load: (api: ApiClient) => Promise<T[]>,
  client = apiClient,
): Promise<T[]> {
  try {
    return await load(client(AbortSignal.timeout(optionalTimeoutMs)));
  } catch (error) {
    console.error('%s unavailable, rendering the page without them', what, error);
    return [];
  }
}

type ListPage<T> = { data: T[]; meta: { nextCursor: string | null } };

export async function readAllPages<T>(
  load: (cursor: string | undefined) => Promise<ListPage<T>>,
): Promise<T[]> {
  const items: T[] = [];
  let cursor: string | undefined;
  do {
    const page = await load(cursor);
    items.push(...page.data);
    cursor = page.meta.nextCursor ?? undefined;
  } while (cursor !== undefined);
  return items;
}
