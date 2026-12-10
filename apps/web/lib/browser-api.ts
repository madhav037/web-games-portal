import { type ApiClient, type ChallengeLineKey, createApiClient } from '@wgp/api-contract';

export const defaultChallengeLine: ChallengeLineKey = 'play-with-me';

export function browserApi(signal?: AbortSignal, { keepalive = false } = {}): ApiClient {
  return createApiClient({
    baseUrl: window.location.origin,
    signal,
    fetch: (request) => fetch(request, { cache: 'no-store', keepalive }),
  });
}
