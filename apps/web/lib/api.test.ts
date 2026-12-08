import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { apiClient, uncachedApiClient } from './api';

const emptyList = JSON.stringify({ data: [], meta: { nextCursor: null } });

function stubFetch() {
  const fetch = vi.fn<(request: Request, init?: { next?: unknown }) => Promise<Response>>(
    async () => new Response(emptyList, { headers: { 'content-type': 'application/json' } }),
  );
  vi.stubGlobal('fetch', fetch);
  return fetch;
}

describe('API client caching', () => {
  beforeEach(() => {
    vi.stubEnv('API_BASE_URL', 'http://api.test');
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it('keeps catalog reads in the data cache for 10 minutes under the catalog tag', async () => {
    const fetch = stubFetch();

    await apiClient().listGames({ limit: 5 });

    expect(fetch.mock.calls[0]?.[0].url).toBe('http://api.test/v1/games?limit=5');
    expect(fetch.mock.calls[0]?.[1]).toEqual({ next: { revalidate: 600, tags: ['catalog'] } });
  });

  it('refreshes catalog reads after CATALOG_REVALIDATE_SECONDS when set', async () => {
    vi.stubEnv('CATALOG_REVALIDATE_SECONDS', '5');
    const fetch = stubFetch();

    await apiClient().listCategories();

    expect(fetch.mock.calls[0]?.[1]).toEqual({ next: { revalidate: 5, tags: ['catalog'] } });
  });

  it('never caches search reads', async () => {
    const fetch = stubFetch();

    await uncachedApiClient().searchGames({ q: 'chess' });

    expect(fetch.mock.calls[0]?.[0].url).toBe('http://api.test/v1/search?q=chess');
    expect(fetch.mock.calls[0]?.[1]?.next).toBeUndefined();
  });
});
