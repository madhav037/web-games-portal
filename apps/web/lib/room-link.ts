import type { IncomingSignal, OutgoingSignal, RoomEvent } from './room-socket';

export type RoomLinkMessage =
  { event: RoomEvent } | { signal: IncomingSignal } | { connection: 'lost' | 'back' };

export interface RoomLink {
  attach(send: ((signal: OutgoingSignal) => void) | undefined): void;
  deliver(message: RoomLinkMessage): void;
  sendSignal(signal: OutgoingSignal): void;
  listen(listener: (message: RoomLinkMessage) => void): () => void;
}

export function roomLink(): RoomLink {
  const listeners = new Set<(message: RoomLinkMessage) => void>();
  let send: ((signal: OutgoingSignal) => void) | undefined;
  return {
    attach(next) {
      send = next;
    },
    deliver(message) {
      for (const listener of listeners) listener(message);
    },
    sendSignal(signal) {
      send?.(signal);
    },
    listen(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
