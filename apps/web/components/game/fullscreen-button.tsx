'use client';

import { Button } from '../ui/button';
import { Icon } from '../ui/icon';
import { useGameSession } from './game-session';

export function FullscreenButton() {
  const { enterFullscreen } = useGameSession();
  return (
    <>
      <span className="md:hidden">
        <Button variant="icon" aria-label="Play fullscreen" onClick={enterFullscreen}>
          <Icon name="fullscreen" size={22} />
        </Button>
      </span>
      <span className="hidden md:inline-flex">
        <Button variant="outline" onClick={enterFullscreen}>
          <Icon name="fullscreen" size={20} />
          Fullscreen
        </Button>
      </span>
    </>
  );
}
