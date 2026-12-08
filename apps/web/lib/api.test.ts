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

const requestsHeldOpenLikeASocket: Request[] = [];

function serveNothing(): void {
  vi.stubEnv('API_BASE_URL', 'http://api.test');
  vi.stubGlobal('fetch', (request: Request) => {
    requestsHeldOpenLikeASocket.push(request);
    return new Promise((_, reject) => {
      request.signal.addEventListener('abort', () => reject(request.signal.reason));
    });
  });
}

describe('apiClient', () => {
  afterEach(() => {
    requestsHeldOpenLikeASocket.length = 0;
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it('gives up on an API that never answers within a few seconds', async () => {
    serveNothing();
    const started = Date.now();

    await expect(apiClient().listGames()).rejects.toMatchObject({ name: 'TimeoutError' });
    expect(Date.now() - started).toBeLessThan(6_000);
  }, 10_000);

  it('gives up on a search the API never answers too', async () => {
    serveNothing();

    await expect(uncachedApiClient().searchGames({ q: 'chess' })).rejects.toMatchObject({
      name: 'TimeoutError',
    });
  }, 10_000);

  it('keeps a signal the caller passes', async () => {
    serveNothing();
    const caller = new AbortController();

    const call = expect(apiClient(caller.signal).listGames()).rejects.toThrow('caller gave up');
    caller.abort(new Error('caller gave up'));

    await call;
  });
});
