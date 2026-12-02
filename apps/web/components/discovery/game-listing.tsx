import type { Game } from '@wgp/api-contract';
import { Button } from '../ui/button';
import { EmptyState } from '../ui/empty-state';
import { GameGrid } from '../ui/game-grid';

export function GameListing({
  games,
  more,
  nextHref,
}: {
  games: Game[];
  more: boolean;
  nextHref: string;
}) {
  if (games.length === 0) {
    return (
      <EmptyState
        title="No games here yet"
        action={
          <Button variant="outline" href="/browse">
            Browse all games
          </Button>
        }
      >
        New games arrive every week. Try another one for now.
      </EmptyState>
    );
  }
  return (
    <>
      <GameGrid games={games} />
      {more ? (
        <div className="mt-8 flex justify-center">
          <Button variant="ink" size="lg" href={nextHref} scroll={false}>
            Show more games
          </Button>
        </div>
      ) : null}
    </>
  );
}
