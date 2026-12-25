import type { ChatMessage, RoomChatApiClient } from '@wgp/api-contract/room-chat';
import { openRealtimeSocket, type RealtimeHandlers } from './realtime-socket';

export type RoomEvent =
  | { v: 1; type: 'message'; roomId: string; message: ChatMessage }
  | {
      v: 1;
      type:
        'member-joined' | 'member-left' | 'member-removed' | 'member-renamed' | 'messages-erased';
      roomId: string;
      memberId: string;
    }
  | {
      v: 1;
      type: 'voice-joined' | 'voice-peers-changed';
      roomId: string;
      memberId: string;
      peers: string[];
    }
  | { v: 1; type: 'voice-left'; roomId: string; memberId: string }
  | { v: 1; type: 'voice-moved'; roomId: string; memberId: string; callId: string }
  | { v: 1; type: 'owner-changed'; roomId: string; ownerId: string }
  | { v: 1; type: 'message-hidden'; roomId: string; messageId: string }
  | { v: 1; type: 'room-closed'; roomId: string };

export type SignalKind = 'offer' | 'answer' | 'candidate';

export interface OutgoingSignal {
  v: 1;
  to: string;
  kind: SignalKind;
  data: unknown;
}

export interface IncomingSignal {
  v: 1;
  from: string;
  kind: SignalKind;
  data: unknown;
}

export interface RoomSocketHandlers extends RealtimeHandlers<RoomEvent> {
  onSignal(signal: IncomingSignal): void;
}

export interface RoomSocket {
  close(): void;
  sendSignal(signal: OutgoingSignal): void;
}

export async function openRoomSocket(
  api: Pick<RoomChatApiClient, 'getRealtimeTicket'>,
  code: string,
  { onSignal, ...handlers }: RoomSocketHandlers,
): Promise<RoomSocket> {
  const socket = await openRealtimeSocket(
    () => api.getRealtimeTicket(code),
    'room-event',
    handlers,
    {
      'voice-signal': (signal) => onSignal(signal as IncomingSignal),
    },
  );
  return {
    close: socket.close,
    sendSignal: (signal) => socket.emit('voice-signal', signal),
  };
}
