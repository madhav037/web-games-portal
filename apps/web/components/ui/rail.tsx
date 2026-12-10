import type { ReactNode } from 'react';
import { GameTile, type TileGame } from './game-tile';

export const railTileClassName = 'w-23 shrink-0 md:w-33';

export function Rail({ children }: { children: ReactNode }) {
  return (
    <ul className="-mx-4 flex gap-3 overflow-x-auto px-4 py-1 no-scrollbar md:mx-0 md:px-0">
      {children}
    </ul>
  );
}

export function RailTile({ game, note }: { game: TileGame; note?: string }) {
  return (
    <li className={railTileClassName}>
      <GameTile game={game} look="square" sizes="(min-width: 768px) 132px, 92px" note={note} />
    </li>
  );
}
