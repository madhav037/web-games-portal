import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GET } from './route';

const randomGame = {
  slug: 'paper-plane-drift',
  title: 'Paper Plane Drift',
  embedUrl: 'https://playgama.com/export/game/paper-plane-drift',
  thumbnailUrl: 'https://static.playgama.com/paper-plane-drift.png',
  publishedAt: '2026-12-01T00:00:00.000Z',
  featured: false,
};

function serveApi(answer: () => Promise<Response>): (Request | RequestInit | undefined)[] {
  const calls: (Request | RequestInit | undefined)[] = [];
  vi.stubGlobal('fetch', async (request: Request, init?: RequestInit) => {
    calls.push(request, init);
    return answer();
  });
  return calls;
}

describe('GET /surprise', () => {
  beforeEach(() => {
    vi.stubEnv('API_BASE_URL', 'http://api.test');
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it('sends the player to a random Game, read afresh, and is never cached or indexed', async () => {
    const calls = serveApi(async () => Response.json({ data: randomGame }));

    const response = await GET();

    expect(response.status).toBe(307);
    expect(response.headers.get('location')).toBe('/game/paper-plane-drift');
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(response.headers.get('x-robots-tag')).toBe('noindex');
    expect(new URL((calls[0] as Request).url).pathname).toBe('/v1/random-game');
    expect(calls[1]).toBeUndefined();
  });

  it.each([
    ['is down', async () => Promise.reject(new TypeError('fetch failed'))],
    [
      'answers an error',
      async () =>
        Response.json(
          { error: { code: 'INTERNAL', message: 'Boom', requestId: 'r1' } },
          { status: 500 },
        ),
    ],
  ])('sends the player to Browse when the API %s, and logs it', async (_, answer) => {
    serveApi(answer);

    const response = await GET();

    expect(response.status).toBe(307);
    expect(response.headers.get('location')).toBe('/browse');
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(response.headers.get('x-robots-tag')).toBe('noindex');
    expect(console.error).toHaveBeenCalledWith(
      '%s unavailable, rendering the page without them',
      'A random Game',
      expect.anything(),
    );
  });
});
