import type { Game } from '@wgp/api-contract';
import { GameTile } from './game-tile';
import { TileSkeleton } from './skeleton';

const gridClassName =
  'grid grid-cols-2 gap-x-3 gap-y-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6';

const tileSizes =
  '(min-width: 1348px) 197px, (min-width: 1024px) calc(15.3vw - 10px), (min-width: 768px) calc(23vw - 9px), (min-width: 640px) calc(33.3vw - 19px), calc(50vw - 22px)';

export function GameGrid({ games }: { games: Game[] }) {
  return (
    <ul className={gridClassName}>
      {games.map((game, index) => (
        <li key={game.slug}>
          <GameTile game={game} sizes={tileSizes} priority={index === 0} />
        </li>
      ))}
    </ul>
  );
}

export function GameGridSkeleton() {
  return (
    <div aria-busy="true" className={gridClassName}>
      {Array.from({ length: 12 }, (_, index) => (
        <TileSkeleton key={index} />
      ))}
    </div>
  );
}
