import { useEffect, useRef } from 'react';
import { sendPlayEvents } from '../../lib/play-events';

const heartbeatMs = 60_000;
const maxDurationMs = 65_000;

export function usePlayEvents(gameSlug: string, loadedAt: number | undefined): void {
  const view = useRef<{ id: string; seq: number }>(undefined);

  useEffect(() => {
    if (loadedAt === undefined || !window.isSecureContext) return;
    if (!view.current) {
      view.current = { id: crypto.randomUUID(), seq: 0 };
      sendPlayEvents([{ type: 'play_start', gameSlug, viewId: view.current.id, seq: 0 }]);
    }
    const { id: viewId } = view.current;
    let visibleSince: number | undefined;
    let heartbeat: ReturnType<typeof setInterval> | undefined;

    const sendVisibleTime = () => {
      if (visibleSince === undefined || !view.current) return;
      const now = performance.now();
      const durationMs = Math.min(Math.round(now - visibleSince), maxDurationMs);
      visibleSince = now;
      if (durationMs < 1) return;
      view.current.seq += 1;
      sendPlayEvents([{ type: 'play_time', gameSlug, viewId, seq: view.current.seq, durationMs }]);
    };

    const stop = () => {
      sendVisibleTime();
      visibleSince = undefined;
      clearInterval(heartbeat);
    };

    const start = () => {
      if (visibleSince !== undefined) return;
      visibleSince = performance.now();
      heartbeat = setInterval(sendVisibleTime, heartbeatMs);
    };

    const onVisibilityChange = () => (document.visibilityState === 'visible' ? start() : stop());

    if (document.visibilityState === 'visible') start();
    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('pagehide', stop);
    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('pagehide', stop);
      stop();
    };
  }, [gameSlug, loadedAt]);
}
