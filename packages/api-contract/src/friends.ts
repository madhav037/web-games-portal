import createClient, { type ClientOptions } from 'openapi-fetch';
import type { components, paths } from './generated/schema.js';
import { expectOk, unwrap } from '@wgp/api-contract';

type Schemas = components['schemas'];

export type CreatedFriendLink = Schemas['CreatedFriendLink'];
export type FriendLink = Schemas['FriendLink'];
export type Friend = Schemas['Friend'];
export type FriendList = Schemas['FriendList'];
export type Presence = Schemas['Presence'];
export type RealtimeTicket = Schemas['RealtimeTicket'];
export type RoomInvite = Schemas['RoomInvite'];

export function createFriendsApiClient(options: ClientOptions) {
  const client = createClient<paths>(options);
  const link = (code: string) => ({ params: { path: { code } } });
  return {
    async createFriendLink(): Promise<CreatedFriendLink> {
      return unwrap(await client.POST('/v1/friend-links')).data;
    },
    async getFriendLink(code: string): Promise<FriendLink> {
      return unwrap(await client.GET('/v1/friend-links/{code}', link(code))).data;
    },
    async acceptFriendLink(code: string): Promise<Friend> {
      return unwrap(await client.POST('/v1/friend-links/{code}/accept', link(code))).data.friend;
    },
    async declineFriendLink(code: string, block = false): Promise<void> {
      expectOk(
        await client.POST('/v1/friend-links/{code}/decline', { ...link(code), body: { block } }),
      );
    },
    async listOpenFriendLinks(): Promise<CreatedFriendLink[]> {
      return unwrap(await client.GET('/v1/me/friend-links')).data;
    },
    async cancelFriendLink(code: string): Promise<void> {
      expectOk(await client.DELETE('/v1/me/friend-links/{code}', link(code)));
    },
    async removeFriend(friendId: string): Promise<void> {
      expectOk(
        await client.DELETE('/v1/me/friends/{friendId}', { params: { path: { friendId } } }),
      );
    },
    async listFriends(): Promise<FriendList> {
      return unwrap(await client.GET('/v1/me/friends')).data;
    },
    async setPresence(roomCode?: string): Promise<void> {
      expectOk(await client.PUT('/v1/me/presence', { body: roomCode ? { roomCode } : {} }));
    },
    async setShowPresence(show: boolean): Promise<void> {
      expectOk(await client.PUT('/v1/me/show-presence', { body: { show } }));
    },
    async getRealtimeTicket(): Promise<RealtimeTicket> {
      return unwrap(await client.POST('/v1/me/realtime-ticket')).data;
    },
    async inviteFriend(code: string, friendId: string): Promise<void> {
      expectOk(
        await client.POST('/v1/rooms/{code}/invites', { ...link(code), body: { friendId } }),
      );
    },
    async listRoomInvites(): Promise<RoomInvite[]> {
      return unwrap(await client.GET('/v1/me/room-invites')).data;
    },
    async dismissRoomInvite(code: string): Promise<void> {
      expectOk(await client.DELETE('/v1/me/room-invites/{code}', link(code)));
    },
  };
}

export type FriendsApiClient = ReturnType<typeof createFriendsApiClient>;
