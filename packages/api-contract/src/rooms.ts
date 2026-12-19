import createClient, { type ClientOptions } from 'openapi-fetch';
import type { components, paths } from './generated/schema.js';
import { expectOk, unwrap } from '@wgp/api-contract';

type Schemas = components['schemas'];

export type Room = Schemas['Room'];
export type CreatedRoom = Schemas['CreatedRoom'];
export type RoomStatus = Schemas['RoomStatus'];
export type RoomMember = Schemas['RoomMember'];
export type ChatAccess = Schemas['ChatAccess'];

export function createRoomsApiClient(options: ClientOptions) {
  const client = createClient<paths>(options);
  return {
    async createRoom(gameSlug: string): Promise<CreatedRoom> {
      return unwrap(await client.POST('/v1/rooms', { body: { gameSlug } })).data;
    },
    async getRoom(code: string): Promise<Room> {
      return unwrap(await client.GET('/v1/rooms/{code}', { params: { path: { code } } })).data;
    },
    async getRoomStatus(code: string): Promise<RoomStatus> {
      return unwrap(await client.GET('/v1/rooms/{code}/me', { params: { path: { code } } })).data;
    },
    async joinRoom(code: string): Promise<RoomStatus> {
      return unwrap(await client.POST('/v1/rooms/{code}/members', { params: { path: { code } } }))
        .data;
    },
    async setChatName(chatName: string): Promise<void> {
      expectOk(await client.PUT('/v1/me/chat-name', { body: { chatName } }));
    },
  };
}

export type RoomsApiClient = ReturnType<typeof createRoomsApiClient>;
