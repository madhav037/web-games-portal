'use client';

import { useEffect } from 'react';
import { startAutoRetry } from '../../lib/auto-retry';
import { GameTopBar } from '../game/game-top-bar';
import { KeepPlayingAndMoods } from '../home/keep-playing-and-moods';
import { Button } from '../ui/button';
import { Icon } from '../ui/icon';

export function ServerError({ retry, gameBar }: { retry: () => void; gameBar: boolean }) {
  useEffect(
    () =>
      startAutoRetry(retry, {
        window,
        document,
        visible: () => document.visibilityState === 'visible',
      }),
    [retry],
  );

  return (
    <main className={`page-container pb-6 ${gameBar ? '' : 'pt-4 md:pt-6'}`}>
      {gameBar ? <GameTopBar /> : null}
      <section
        aria-labelledby="hit-a-snag"
        className="rounded-xl bg-stage px-5 py-7 text-white md:px-10 md:py-11"
      >
        <h1 id="hit-a-snag" className="text-display-xl">
          Hit a snag
        </h1>
        <p className="mt-2 max-w-[42ch] font-bold md:text-xl">
          This page didn’t load. It’s on our side, and we keep trying by ourselves.
        </p>
        <div className="mt-6 flex flex-wrap items-center gap-3">
          <Button variant="sun" size="lg" onClick={retry}>
            Try again
          </Button>
          <Button variant="outline" size="lg" href="/">
            <Icon name="home" size={22} />
            Home
          </Button>
        </div>
      </section>
      <KeepPlayingAndMoods className="mt-8 md:mt-10" />
    </main>
  );
}
