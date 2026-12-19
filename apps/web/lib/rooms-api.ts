import { createRoomsApiClient, type RoomsApiClient } from '@wgp/api-contract/rooms';
import { browserClientOptions } from './browser-api';

export function roomsApi(signal?: AbortSignal): RoomsApiClient {
  return createRoomsApiClient(browserClientOptions(signal));
}
