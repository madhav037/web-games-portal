'use client';

import { clearRecentGames, deviceStorage } from '../../lib/recent-games';
import { useRecentGames } from '../../lib/use-recent-games';
import { Button } from '../ui/button';
import { EmptyState } from '../ui/empty-state';
import { GameGrid, GameGridSkeleton } from '../ui/game-grid';

export function RecentGamesGrid() {
  const games = useRecentGames();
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
        <p className="font-bold text-soft">Newest first, kept only on this device.</p>
        <Button variant="text" onClick={() => clearRecentGames(deviceStorage())}>
          Clear
        </Button>
      </div>
      <GameGrid games={games} />
    </>
  );
}
