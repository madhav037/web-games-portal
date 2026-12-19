'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

export type AccountRead<T> = (slug: string, signal: AbortSignal) => Promise<T>;

export function useAccountAnswer<T>(
  signedIn: boolean,
  slug: string,
  read: AccountRead<T>,
): [T | undefined, (value: T) => void] {
  const [answer, setAnswer] = useState<{ slug: string; value: T }>();
  const reading = useRef<AbortController>(undefined);

  useEffect(() => {
    if (!signedIn) return;
    const controller = new AbortController();
    reading.current = controller;
    read(slug, controller.signal)
      .then((value) => {
        if (!controller.signal.aborted) setAnswer({ slug, value });
      })
      .catch(() => undefined);
    return () => controller.abort();
  }, [signedIn, slug, read]);

  const choose = useCallback(
    (value: T) => {
      reading.current?.abort();
      setAnswer({ slug, value });
    },
    [slug],
  );

  return [answer?.slug === slug ? answer.value : undefined, choose];
}
