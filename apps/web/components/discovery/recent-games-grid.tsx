'use client';

import { deviceStorage } from '../../lib/device-list';
import { clearRecentGames, recentGames } from '../../lib/recent-games';
import { useDeviceList } from '../../lib/use-device-list';
import { Button } from '../ui/button';
import { EmptyState } from '../ui/empty-state';
import { GameGrid, GameGridSkeleton } from '../ui/game-grid';

export function RecentGamesGrid() {
  const games = useDeviceList(recentGames);
  if (games === null) {
    return (
      <div aria-busy="true">
        <GameGridSkeleton />
      </div>
    );
  }
  if (games.length === 0) {
    return (
      <EmptyState
        title="Nothing played yet"
        action={
          <Button variant="ink" href="/">
            Find a game
          </Button>
        }
      >
        Games you play on this device show up here, so you can jump straight back in.
      </EmptyState>
    );
  }
  return (
    <>
      <div className="mb-4 flex items-center justify-between gap-4">
        <p className="font-bold text-soft">
          Newest first,{' '}
          <span className="[html[data-signed-in]_&]:hidden">kept only on this device.</span>
          <span className="hidden [html[data-signed-in]_&]:inline">
            on every device you sign in on.
          </span>
        </p>
        <span className="[html[data-signed-in]_&]:hidden">
          <Button variant="text" onClick={() => clearRecentGames(deviceStorage())}>
            Clear
          </Button>
        </span>
      </div>
      <GameGrid games={games} />
    </>
  );
}
