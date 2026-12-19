import type { PlayEvent, PlayEventBatch } from '@wgp/api-contract';
import { playEventsPath } from '@wgp/api-contract/play-events-path';

export function sendPlayEvents(events: PlayEvent[]): void {
  const body = JSON.stringify({ events } satisfies PlayEventBatch);
  if (navigator.sendBeacon?.(playEventsPath, new Blob([body], { type: 'application/json' }))) {
    return;
  }
  fetch(playEventsPath, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body,
    keepalive: true,
  }).catch(() => undefined);
}
