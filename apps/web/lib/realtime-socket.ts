import type { UserEvent } from './friend-presence';

export interface RealtimeHandlers<Event> {
  onConnect(): void;
  onDisconnect(): void;
  onEvent(event: Event): void;
  onUserEvent?(event: UserEvent): void;
}

export interface RealtimeSocket {
  close(): void;
  emit(eventName: string, payload: unknown): void;
}

interface Ticket {
  ticket: string;
  url: string;
}

const retryMs = 2_000;

export async function openRealtimeSocket<Event>(
  getTicket: () => Promise<Ticket>,
  eventName: 'room-event' | 'user-event',
  handlers: RealtimeHandlers<Event>,
  listeners: Record<string, (payload: unknown) => void> = {},
): Promise<RealtimeSocket> {
  const [{ io }, first] = await Promise.all([import('socket.io-client'), getTicket()]);
  let unused: string | undefined = first.ticket;
  const address = new URL(first.url);
  const socket = io(address.origin, {
    path: `${address.pathname.replace(/\/$/, '')}/socket.io/`,
    transports: ['websocket'],
    reconnectionDelayMax: retryMs,
    auth: (send) => {
      const ticket = unused;
      unused = undefined;
      (ticket ? Promise.resolve(ticket) : getTicket().then((next) => next.ticket))
        .then((value) => send({ ticket: value }))
        .catch(() => send({}));
    },
  });
  let retry: ReturnType<typeof setTimeout> | undefined;
  let down = false;
  const lost = () => {
    if (down) return;
    down = true;
    handlers.onDisconnect();
  };
  socket.on('connect', () => {
    down = false;
    handlers.onConnect();
  });
  socket.on('disconnect', lost);
  socket.io.on('close', lost);
  socket.on('connect_error', () => {
    lost();
    if (!socket.active) retry = setTimeout(() => socket.connect(), retryMs);
  });
  socket.on(eventName, handlers.onEvent);
  if (handlers.onUserEvent && eventName !== 'user-event')
    socket.on('user-event', handlers.onUserEvent);
  for (const [name, listener] of Object.entries(listeners)) socket.on(name, listener);
  return {
    close: () => {
      clearTimeout(retry);
      socket.disconnect();
    },
    emit: (name, payload) => {
      socket.emit(name, payload);
    },
  };
}
