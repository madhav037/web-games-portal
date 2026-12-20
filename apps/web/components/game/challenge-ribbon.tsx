'use client';

import { useEffect, useRef, useState } from 'react';
import { browserApi } from '../../lib/browser-api';
import { Button } from '../ui/button';
import { Icon } from '../ui/icon';
import { useGameSession } from './game-session';

function useCountOpenOnce(code: string) {
  const counted = useRef(false);
  useEffect(() => {
    if (counted.current) return;
    counted.current = true;
    browserApi()
      .then((api) => api.countChallengeOpen(code))
      .catch(() => undefined);
  }, [code]);
}

export function ChallengeRibbon({ code, message }: { code: string; message: string }) {
  const [open, setOpen] = useState(true);
  const { fullscreen } = useGameSession();
  useCountOpenOnce(code);

  useEffect(() => {
    if (fullscreen !== 'off') setOpen(false);
  }, [fullscreen]);

  useEffect(() => {
    const closeOnPlay = () => {
      if (document.activeElement instanceof HTMLIFrameElement) setOpen(false);
    };
    window.addEventListener('blur', closeOnPlay);
    return () => window.removeEventListener('blur', closeOnPlay);
  }, []);

  if (!open) return null;
  return (
    <section
      aria-label="Message from a friend"
      className="pointer-events-none absolute top-3 left-3 z-10 max-w-[min(78%,420px)] -rotate-2 rounded-lg bg-tomato py-2.5 pr-12 pl-4 text-on-brand shadow-lift md:top-5 md:left-5 md:py-3.5 md:pr-13 md:pl-5"
    >
      <p className="text-sm font-extrabold">A friend sent you this game</p>
      <p className="mt-0.5 font-display text-display-md font-bold md:text-display-lg">
        “{message}”
      </p>
      <span className="pointer-events-auto absolute top-0.5 right-0.5">
        <Button variant="icon" aria-label="Close the message" onClick={() => setOpen(false)}>
          <Icon name="close" size={20} className="text-on-brand" />
        </Button>
      </span>
    </section>
  );
}
