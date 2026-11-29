'use client';

import type { Game } from '@wgp/api-contract';
import { useEffect, useRef, useState } from 'react';

export function GameFrame({ game }: { game: Game }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    const trackFocus = () => setFocused(document.activeElement === frame.current);
    window.addEventListener('blur', trackFocus);
    window.addEventListener('focus', trackFocus);
    return () => {
      window.removeEventListener('blur', trackFocus);
      window.removeEventListener('focus', trackFocus);
    };
  }, []);

  return (
    <iframe
      ref={frame}
      src={game.embedUrl}
      title={`Play ${game.title}`}
      sandbox="allow-scripts allow-same-origin allow-popups allow-forms"
      allow="fullscreen; autoplay; gamepad"
      loading="lazy"
      data-focused={focused || undefined}
      className="mt-4 aspect-video w-full rounded border-0 focus:outline-4 focus:outline-offset-2 focus:outline-blue-700 data-focused:outline-4 data-focused:outline-offset-2 data-focused:outline-blue-700"
    />
  );
}
