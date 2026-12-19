'use client';

import type { MouseEvent, ReactNode } from 'react';
import { Button } from '../ui/button';
import { swipeFeedMarker } from './swipe-feed-marker';

function backInHistory(event: MouseEvent) {
  if (!document.referrer || new URL(document.referrer).origin !== location.origin) return;
  event.preventDefault();
  history.back();
}

export function SwipeShell({
  position,
  icons,
  children,
}: {
  position: ReactNode;
  icons: Record<'back' | 'home', ReactNode>;
  children: ReactNode;
}) {
  return (
    <main
      data-swipe-feed={swipeFeedMarker}
      className="flex h-svh flex-col overflow-hidden bg-stage text-white"
    >
      <h1 className="sr-only">Swipe through games</h1>
      <header className="flex min-h-14 shrink-0 items-center gap-2.5 px-3 py-1.5">
        <Button variant="icon" tone="sun" href="/" onClick={backInHistory} aria-label="Back">
          {icons.back}
        </Button>
        <p className="flex-1 text-center font-extrabold tabular-nums">{position}</p>
        <Button variant="icon" href="/" aria-label="Home">
          {icons.home}
        </Button>
      </header>
      {children}
    </main>
  );
}
