import type { ApiClient, ChallengeLineKey } from '@wgp/api-contract';

export const defaultChallengeLine: ChallengeLineKey = 'play-with-me';

export const browserClientOptions = (signal?: AbortSignal, { keepalive = false } = {}) => ({
  baseUrl: window.location.origin,
  signal,
  fetch: (request: Request) => fetch(request, { cache: 'no-store', keepalive }),
});

export async function browserApi(
  signal?: AbortSignal,
  options: { keepalive?: boolean } = {},
): Promise<ApiClient> {
  const { createApiClient } = await import('@wgp/api-contract');
  return createApiClient(browserClientOptions(signal, options));
}
