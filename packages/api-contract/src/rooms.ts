import createClient, { type ClientOptions } from 'openapi-fetch';
import type { components, paths } from './generated/schema.js';
import { expectOk, unwrap } from '@wgp/api-contract';

type Schemas = components['schemas'];

export type Room = Schemas['Room'];
export type CreatedRoom = Schemas['CreatedRoom'];
export type RoomStatus = Schemas['RoomStatus'];
export type RoomMember = Schemas['RoomMember'];
export type ChatMessage = Schemas['ChatMessage'];
export type ChatMessagePage = Schemas['ChatMessagePage'];
export type RealtimeTicket = Schemas['RealtimeTicket'];
export type ListChatMessagesQuery = NonNullable<
  paths['/v1/rooms/{code}/messages']['get']['parameters']['query']
>;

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
    async listMessages(code: string, query: ListChatMessagesQuery = {}): Promise<ChatMessagePage> {
      return unwrap(
        await client.GET('/v1/rooms/{code}/messages', { params: { path: { code }, query } }),
      );
    },
    async sendMessage(code: string, body: string): Promise<ChatMessage> {
      return unwrap(
        await client.POST('/v1/rooms/{code}/messages', {
          params: { path: { code } },
          body: { body },
        }),
      ).data;
    },
    async getRealtimeTicket(code: string): Promise<RealtimeTicket> {
      return unwrap(await client.POST('/v1/rooms/{code}/ticket', { params: { path: { code } } }))
        .data;
    },
    async setChatName(chatName: string): Promise<void> {
      expectOk(await client.PUT('/v1/me/chat-name', { body: { chatName } }));
    },
  };
}

export type RoomsApiClient = ReturnType<typeof createRoomsApiClient>;
