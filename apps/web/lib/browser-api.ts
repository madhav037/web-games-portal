import { type ApiClient, type ChallengeLineKey, createApiClient } from '@wgp/api-contract';

export const defaultChallengeLine: ChallengeLineKey = 'play-with-me';

export const browserClientOptions = (signal?: AbortSignal) => ({
  baseUrl: window.location.origin,
  signal,
  fetch: (request: Request) => fetch(request, { cache: 'no-store' }),
});

export function browserApi(signal?: AbortSignal): ApiClient {
  return createApiClient(browserClientOptions(signal));
}
