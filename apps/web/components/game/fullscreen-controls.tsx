'use client';

import { ChevronDown } from 'lucide-react';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { Button } from '../ui/button';
import { useGameSession } from './game-session';

const hideAfterMs = 3000;
const touchQuery = '(pointer: coarse)';

export function FullscreenControls({ exitIcon }: { exitIcon: ReactNode }) {
  const { exitFullscreen, setFullscreenTools, setFullscreenBadge } = useGameSession();
  const controls = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState(true);

  useEffect(() => {
    if (!shown || !matchMedia(touchQuery).matches) return;
    const timer = setInterval(() => {
      if (!controls.current?.querySelector(':focus-visible')) setShown(false);
    }, hideAfterMs);
    return () => clearInterval(timer);
  }, [shown]);

  return (
    <>
      <div
        ref={controls}
        data-shown={shown || undefined}
        onFocus={() => setShown(true)}
        className="pointer-events-none absolute top-2.5 right-2.5 z-10 flex -translate-y-20 gap-2 opacity-0 motion-safe:transition-[translate,opacity] motion-safe:duration-200 data-shown:pointer-events-auto data-shown:translate-y-0 data-shown:opacity-100"
      >
        <div ref={setFullscreenTools} className="contents" />
        <Button variant="ink" onClick={exitFullscreen}>
          {exitIcon}
          Exit fullscreen
        </Button>
      </div>
      <button
        type="button"
        aria-label="Show game controls"
        hidden={shown}
        onClick={() => setShown(true)}
        className="absolute top-0 left-1/2 z-10 flex h-11 min-w-16 -translate-x-1/2 items-start justify-center"
      >
        <span className="flex h-6 min-w-16 items-center justify-center gap-1.5 rounded-b-md bg-bar/75 px-2.5 text-white">
          <ChevronDown size={18} strokeWidth={3} aria-hidden="true" />
          <span
            ref={setFullscreenBadge}
            aria-hidden="true"
            className="pointer-events-none contents"
          />
        </span>
      </button>
    </>
  );
}
