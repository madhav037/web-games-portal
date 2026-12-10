import { useEffect, useRef } from 'react';
import { sendPlayEvents } from '../../lib/play-events';

export function usePlayEvents(gameSlug: string, loadedAt: number | undefined): void {
  const started = useRef(false);

  useEffect(() => {
    if (loadedAt === undefined || started.current || !window.isSecureContext) return;
    started.current = true;
    sendPlayEvents([{ type: 'play_start', gameSlug, viewId: crypto.randomUUID(), seq: 0 }]);
  }, [gameSlug, loadedAt]);
}
