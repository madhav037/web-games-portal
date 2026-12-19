import { createRoomVoiceApiClient, type RoomVoiceApiClient } from '@wgp/api-contract/room-voice';
import { browserClientOptions } from './browser-api';

export function roomVoiceApi(options: { keepalive?: boolean } = {}): RoomVoiceApiClient {
  return createRoomVoiceApiClient(browserClientOptions(undefined, options));
}
