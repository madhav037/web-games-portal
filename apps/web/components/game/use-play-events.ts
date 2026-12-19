import { useEffect, useRef } from 'react';
import type { PlayView } from './play-session';

export function usePlayEvents(gameSlug: string, loadedAt: number | undefined): void {
  const view: PlayView = useRef(undefined);

  useEffect(() => {
    if (loadedAt === undefined || !window.isSecureContext) return;
    let ended = false;
    let stop: (() => void) | undefined;
    import('./play-session')
      .then(({ startPlaySession }) => {
        if (!ended) stop = startPlaySession(gameSlug, view);
      })
      .catch((error: unknown) => console.warn('Play events did not start', error));
    return () => {
      ended = true;
      stop?.();
    };
  }, [gameSlug, loadedAt]);
}
