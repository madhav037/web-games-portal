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
  const firstTicket = getTicket();
  firstTicket.catch(() => undefined);
  const { io } = await import('socket.io-client');
  let socket: ReturnType<typeof io> | undefined;
  let retry: ReturnType<typeof setTimeout> | undefined;
  let closed = false;
  let down = false;
  const lost = () => {
    if (down) return;
    down = true;
    handlers.onDisconnect();
  };
  const open = (first: Ticket) => {
    let unused: string | undefined = first.ticket;
    const address = new URL(first.url);
    const opened = io(address.origin, {
      path: `${address.pathname.replace(/\/$/, '')}/socket.io/`,
      transports: ['websocket'],
      reconnectionDelayMax: retryMs,
      autoConnect: false,
      forceNew: true,
      auth: (send) => {
        const ticket = unused;
        unused = undefined;
        (ticket ? Promise.resolve(ticket) : getTicket().then((next) => next.ticket))
          .then((value) => send({ ticket: value }))
          .catch(() => send({}));
      },
    });
    opened.on('connect', () => {
      down = false;
      handlers.onConnect();
    });
    opened.on('disconnect', lost);
    opened.io.on('close', lost);
    opened.on('connect_error', () => {
      lost();
      if (!opened.active) retry = setTimeout(() => opened.connect(), retryMs);
    });
    opened.on(eventName, handlers.onEvent);
    if (handlers.onUserEvent && eventName !== 'user-event')
      opened.on('user-event', handlers.onUserEvent);
    for (const [name, listener] of Object.entries(listeners)) opened.on(name, listener);
    const manager = opened.io;
    const openManager = manager.open.bind(manager);
    let watched: typeof manager.engine | undefined;
    manager.open = (done) => {
      openManager(done);
      const { engine } = manager;
      if (engine === watched) return manager;
      watched = engine;
      let settled = false;
      const settle = () => {
        settled = true;
      };
      engine.once('open', settle);
      engine.once('error', settle);
      engine.once('close', () => {
        if (settled || closed) return;
        opened.disconnect();
        lost();
        retry = setTimeout(() => opened.connect(), retryMs);
      });
      return manager;
    };
    opened.connect();
    return opened;
  };
  const start = (ticket = getTicket()) => {
    ticket.then(
      (first) => {
        if (!closed) socket = open(first);
      },
      () => {
        lost();
        if (!closed) retry = setTimeout(start, retryMs);
      },
    );
  };
  start(firstTicket);
  return {
    close: () => {
      closed = true;
      clearTimeout(retry);
      socket?.disconnect();
    },
    emit: (name, payload) => {
      socket?.emit(name, payload);
    },
  };
}
