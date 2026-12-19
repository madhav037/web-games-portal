import { createFriendsApiClient, type FriendsApiClient } from '@wgp/api-contract/friends';
import { browserClientOptions } from './browser-api';

export function friendsApi(signal?: AbortSignal): FriendsApiClient {
  return createFriendsApiClient(browserClientOptions(signal));
}
