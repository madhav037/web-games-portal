import type { ChatMessage, RoomChatApiClient } from '@wgp/api-contract/room-chat';
import { openRealtimeSocket, type RealtimeHandlers } from './realtime-socket';

export type RoomEvent =
  | { v: 1; type: 'message'; roomId: string; message: ChatMessage }
  | {
      v: 1;
      type: 'member-joined' | 'member-left' | 'member-removed';
      roomId: string;
      memberId: string;
    }
  | { v: 1; type: 'owner-changed'; roomId: string; ownerId: string }
  | { v: 1; type: 'message-hidden'; roomId: string; messageId: string }
  | { v: 1; type: 'room-closed'; roomId: string };

export function openRoomSocket(
  api: Pick<RoomChatApiClient, 'getRealtimeTicket'>,
  code: string,
  handlers: RealtimeHandlers<RoomEvent>,
): Promise<() => void> {
  return openRealtimeSocket(() => api.getRealtimeTicket(code), 'room-event', handlers);
}
