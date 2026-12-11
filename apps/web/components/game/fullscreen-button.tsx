'use client';

import type { ReactNode } from 'react';
import { Button } from '../ui/button';
import { useGameSession } from './game-session';

export function FullscreenButton({
  icon,
  compactIcon,
}: {
  icon: ReactNode;
  compactIcon: ReactNode;
}) {
  const { enterFullscreen } = useGameSession();
  return (
    <>
      <span className="md:hidden">
        <Button variant="icon" aria-label="Play fullscreen" onClick={enterFullscreen}>
          {compactIcon}
        </Button>
      </span>
      <span className="hidden md:inline-flex">
        <Button variant="outline" onClick={enterFullscreen}>
          {icon}
          Fullscreen
        </Button>
      </span>
    </>
  );
}
