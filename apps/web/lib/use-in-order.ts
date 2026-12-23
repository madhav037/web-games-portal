'use client';

import { useRef } from 'react';

type Write<T> = { shown: T; next: T; send: () => Promise<void>; undo: (saved: T) => void };
type Queue<T> = { key: string; last: Promise<void>; waiting: number; saved?: { value: T } };

export function useInOrder<T>(key: string): (write: Write<T>) => Promise<void> {
  const queue = useRef<Queue<T>>(undefined);
  return async ({ shown, next, send, undo }) => {
    if (queue.current?.key !== key) queue.current = { key, last: Promise.resolve(), waiting: 0 };
    const state = queue.current;
    if (state.waiting === 0) state.saved = { value: shown };
    state.waiting += 1;
    const sent = state.last.then(send, send);
    state.last = sent.catch(() => undefined);
    try {
      await sent;
      state.saved = { value: next };
    } catch (error) {
      if (state.waiting === 1 && state.saved) undo(state.saved.value);
      throw error;
    } finally {
      state.waiting -= 1;
    }
  };
}
