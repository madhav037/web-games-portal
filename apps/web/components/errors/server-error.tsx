'use client';

import { useEffect } from 'react';
import { startAutoRetry } from '../../lib/auto-retry';
import { GameTopBar } from '../game/game-top-bar';
import { KeepPlayingAndMoods } from '../home/keep-playing-and-moods';
import { LazyKeepPlayingSlot } from '../home/lazy-keep-playing-slot';
import { Button } from '../ui/button';
import { Icon } from '../ui/icon';
import { StagePanel } from './stage-panel';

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
      <StagePanel
        id="hit-a-snag"
        title="Hit a snag"
        message="This page didn’t load. It’s on our side, and we keep trying by ourselves."
        actions={
          <>
            <Button variant="sun" size="lg" onClick={retry}>
              Try again
            </Button>
            <Button variant="outline" size="lg" href="/">
              <Icon name="home" size={22} />
              Home
            </Button>
          </>
        }
      />
      <KeepPlayingAndMoods Slot={LazyKeepPlayingSlot} className="mt-8 md:mt-10" />
    </main>
  );
}
