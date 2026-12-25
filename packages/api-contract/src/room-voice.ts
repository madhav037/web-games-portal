import createClient, { type ClientOptions } from 'openapi-fetch';
import type { components, paths } from './generated/schema.js';
import { expectOk, unwrap } from '@wgp/api-contract';

export type VoiceSeat = components['schemas']['VoiceSeat'];

export function createRoomVoiceApiClient(options: ClientOptions) {
  const client = createClient<paths>(options);
  const params = (code: string, callId: string) => ({
    params: { path: { code }, query: { callId } },
  });
  return {
    async joinVoice(code: string, callId: string): Promise<VoiceSeat> {
      return unwrap(await client.POST('/v1/rooms/{code}/voice', params(code, callId))).data;
    },
    async renewVoice(code: string, callId: string): Promise<void> {
      expectOk(await client.PUT('/v1/rooms/{code}/voice', params(code, callId)));
    },
    async leaveVoice(code: string, callId: string): Promise<void> {
      expectOk(await client.DELETE('/v1/rooms/{code}/voice', params(code, callId)));
    },
  };
}

export type RoomVoiceApiClient = ReturnType<typeof createRoomVoiceApiClient>;
