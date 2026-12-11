import type { ReactNode } from 'react';
import { GameTile, type TileGame } from './game-tile';
import { TileSkeleton } from './skeleton';

const gridClassName = 'grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6';

// shortcut: pixel values assume the 1240 px --container-page, its gutters and the gap-3 grid gap, update them when any of those change
const tileSizes =
  '(min-width: 1348px) 197px, (min-width: 1024px) calc(15.3vw - 10px), (min-width: 768px) calc(23vw - 9px), (min-width: 640px) calc(33.3vw - 19px), calc(50vw - 22px)';

const skeletonTileCount = 12;

export function GameGrid<T extends TileGame>({
  games,
  aboveTheFold = true,
  label,
  noteOf,
}: {
  games: T[];
  aboveTheFold?: boolean;
  label?: string;
  noteOf?: (game: T) => ReactNode;
}) {
  return (
    <ul className={gridClassName} aria-label={label}>
      {games.map((game, index) => (
        <li key={game.slug}>
          <GameTile
            game={game}
            sizes={tileSizes}
            priority={aboveTheFold && index === 0}
            note={noteOf?.(game)}
          />
        </li>
      ))}
    </ul>
  );
}

export function GameGridSkeleton() {
  return (
    <div className={gridClassName}>
      <span className="sr-only">Loading games</span>
      {Array.from({ length: skeletonTileCount }, (_, index) => (
        <TileSkeleton key={index} />
      ))}
    </div>
  );
}
