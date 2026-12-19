import { createRoomChatApiClient, type RoomChatApiClient } from '@wgp/api-contract/room-chat';
import { browserClientOptions } from './browser-api';

export function roomChatApi(signal?: AbortSignal): RoomChatApiClient {
  return createRoomChatApiClient(browserClientOptions(signal));
}
