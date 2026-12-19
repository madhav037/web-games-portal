import type { ChatMessage, RoomChatApiClient } from '@wgp/api-contract/room-chat';

export type RoomEvent =
  | { v: 1; type: 'message'; roomId: string; message: ChatMessage }
  | {
      v: 1;
      type: 'member-joined' | 'member-left' | 'member-removed';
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

export interface RoomSocketHandlers {
  onConnect(): void;
  onDisconnect(): void;
  onEvent(event: RoomEvent): void;
  onSignal(signal: IncomingSignal): void;
}

export interface RoomSocket {
  close(): void;
  sendSignal(signal: OutgoingSignal): void;
}

const retryMs = 2_000;

export async function openRoomSocket(
  api: Pick<RoomChatApiClient, 'getRealtimeTicket'>,
  code: string,
  handlers: RoomSocketHandlers,
): Promise<RoomSocket> {
  const [{ io }, first] = await Promise.all([
    import('socket.io-client'),
    api.getRealtimeTicket(code),
  ]);
  let unused: string | undefined = first.ticket;
  const address = new URL(first.url);
  const socket = io(address.origin, {
    path: `${address.pathname.replace(/\/$/, '')}/socket.io/`,
    transports: ['websocket'],
    reconnectionDelayMax: retryMs,
    auth: (send) => {
      const ticket = unused;
      unused = undefined;
      (ticket ? Promise.resolve(ticket) : api.getRealtimeTicket(code).then((next) => next.ticket))
        .then((value) => send({ ticket: value }))
        .catch(() => send({}));
    },
  });
  let retry: ReturnType<typeof setTimeout> | undefined;
  socket.on('connect', handlers.onConnect);
  socket.on('disconnect', handlers.onDisconnect);
  socket.on('connect_error', () => {
    handlers.onDisconnect();
    if (!socket.active) retry = setTimeout(() => socket.connect(), retryMs);
  });
  socket.on('room-event', handlers.onEvent);
  socket.on('voice-signal', handlers.onSignal);
  return {
    close() {
      clearTimeout(retry);
      socket.disconnect();
    },
    sendSignal(signal) {
      socket.emit('voice-signal', signal);
    },
  };
}
