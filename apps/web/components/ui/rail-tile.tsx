import { GameTile, type TileGame } from './game-tile';
import { railTileClassName } from './rail';

export function RailTile({ game }: { game: TileGame }) {
  return (
    <li className={railTileClassName}>
      <GameTile game={game} look="square" sizes="(min-width: 768px) 132px, 92px" />
    </li>
  );
}
