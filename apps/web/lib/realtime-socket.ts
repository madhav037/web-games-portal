import type { UserEvent } from './friend-presence';

export interface RealtimeHandlers<Event> {
  onConnect(): void;
  onDisconnect(): void;
  onEvent(event: Event): void;
  onUserEvent?(event: UserEvent): void;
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
): Promise<() => void> {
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
  socket.on('connect', handlers.onConnect);
  socket.on('disconnect', handlers.onDisconnect);
  socket.on('connect_error', () => {
    handlers.onDisconnect();
    if (!socket.active) retry = setTimeout(() => socket.connect(), retryMs);
  });
  socket.on(eventName, handlers.onEvent);
  if (handlers.onUserEvent && eventName !== 'user-event')
    socket.on('user-event', handlers.onUserEvent);
  return () => {
    clearTimeout(retry);
    socket.disconnect();
  };
}
