'use client';

import { useRef } from 'react';

export function useInOrder(): (write: () => Promise<void>) => Promise<void> {
  const last = useRef<Promise<void>>(Promise.resolve());
  return (write) => {
    const next = last.current.then(write, write);
    last.current = next;
    return next;
  };
}
