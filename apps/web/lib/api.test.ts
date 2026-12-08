import { afterEach, describe, expect, it, vi } from 'vitest';
import { apiClient } from './api';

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

  it('keeps a signal the caller passes', async () => {
    serveNothing();
    const caller = new AbortController();

    const call = expect(apiClient(caller.signal).listGames()).rejects.toThrow('caller gave up');
    caller.abort(new Error('caller gave up'));

    await call;
  });
});
