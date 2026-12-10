import { type ApiClient, type ChallengeLineKey, createApiClient } from '@wgp/api-contract';

export const defaultChallengeLine: ChallengeLineKey = 'play-with-me';

export const browserClientOptions = (signal?: AbortSignal, { keepalive = false } = {}) => ({
  baseUrl: window.location.origin,
  signal,
  fetch: (request: Request) => fetch(request, { cache: 'no-store', keepalive }),
});

export function browserApi(signal?: AbortSignal, options: { keepalive?: boolean } = {}): ApiClient {
  return createApiClient(browserClientOptions(signal, options));
}
