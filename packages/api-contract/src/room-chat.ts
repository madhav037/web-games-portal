import createClient, { type ClientOptions } from 'openapi-fetch';
import type { components, paths } from './generated/schema.js';
import { expectOk, unwrap } from '@wgp/api-contract';

type Schemas = components['schemas'];

export type ChatMessage = Schemas['ChatMessage'];
export type ChatMessagePage = Schemas['ChatMessagePage'];
export type RealtimeTicket = Schemas['RealtimeTicket'];
export type ChatReportReason = Schemas['ChatReportReason'];
export type CreateChatReport = Schemas['CreateChatReport'];
export type BlockedPlayer = Schemas['BlockedPlayer'];
export type ListChatMessagesQuery = NonNullable<
  paths['/v1/rooms/{code}/messages']['get']['parameters']['query']
>;

export function createRoomChatApiClient(options: ClientOptions) {
  const client = createClient<paths>(options);
  return {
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
    async leaveRoom(code: string): Promise<void> {
      expectOk(await client.DELETE('/v1/rooms/{code}/members/me', { params: { path: { code } } }));
    },
    async removeMember(code: string, memberId: string): Promise<void> {
      expectOk(
        await client.DELETE('/v1/rooms/{code}/members/{memberId}', {
          params: { path: { code, memberId } },
        }),
      );
    },
    async listChatReportReasons(): Promise<ChatReportReason[]> {
      return unwrap(await client.GET('/v1/reports/chat-reasons')).data;
    },
    async reportInRoom(code: string, report: CreateChatReport): Promise<void> {
      expectOk(
        await client.POST('/v1/rooms/{code}/reports', {
          params: { path: { code } },
          body: report,
        }),
      );
    },
    async listBlocks(): Promise<BlockedPlayer[]> {
      return unwrap(await client.GET('/v1/me/blocks')).data;
    },
    async blockMember(memberId: string): Promise<void> {
      expectOk(await client.PUT('/v1/me/blocks/{memberId}', { params: { path: { memberId } } }));
    },
    async unblockMember(memberId: string): Promise<void> {
      expectOk(await client.DELETE('/v1/me/blocks/{memberId}', { params: { path: { memberId } } }));
    },
    async getRealtimeTicket(code: string): Promise<RealtimeTicket> {
      return unwrap(await client.POST('/v1/rooms/{code}/ticket', { params: { path: { code } } }))
        .data;
    },
  };
}

export type RoomChatApiClient = ReturnType<typeof createRoomChatApiClient>;
