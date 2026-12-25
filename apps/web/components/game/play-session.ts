import type { PlayEvent } from '@wgp/api-contract';
import { sendPlayEvents } from '../../lib/play-events';

const heartbeatMs = 60_000;
const heartbeatsPerRequest = 5;
const maxDurationMs = 65_000;

export type PlayView = { current: { id: string; seq: number } | undefined };

export type PlaySource = PlayEvent['source'];

export function startPlaySession(
  gameSlug: string,
  view: PlayView,
  source?: PlaySource,
): () => void {
  const from = source === undefined ? {} : { source };
  if (!view.current) {
    view.current = { id: crypto.randomUUID(), seq: 0 };
    sendPlayEvents([{ type: 'play_start', gameSlug, viewId: view.current.id, seq: 0, ...from }]);
  }
  const { id: viewId } = view.current;
  let visibleSince: number | undefined;
  let heartbeat: ReturnType<typeof setInterval> | undefined;
  let unsent: PlayEvent[] = [];

  const sendUnsent = () => {
    if (unsent.length > 0) sendPlayEvents(unsent);
    unsent = [];
  };

  const addVisibleTime = () => {
    if (visibleSince === undefined || !view.current) return;
    const now = performance.now();
    const durationMs = Math.min(Math.round(now - visibleSince), maxDurationMs);
    visibleSince = now;
    if (durationMs < 1) return;
    view.current.seq += 1;
    unsent.push({
      type: 'play_time',
      gameSlug,
      viewId,
      seq: view.current.seq,
      durationMs,
      ...from,
    });
    if (unsent.length === heartbeatsPerRequest) sendUnsent();
  };

  const stop = () => {
    addVisibleTime();
    sendUnsent();
    visibleSince = undefined;
    clearInterval(heartbeat);
  };

  const start = () => {
    if (visibleSince !== undefined) return;
    visibleSince = performance.now();
    heartbeat = setInterval(addVisibleTime, heartbeatMs);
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
}
