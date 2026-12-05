import type { Game } from '@wgp/api-contract';
import { isAddedThisWeek } from '../../lib/new-games';
import { GameTile } from './game-tile';

const fullMosaic = 9;

// shortcut: pixel values assume the 1240 px --container-page and the gaps below, update them when either changes
const tileSizes = {
  small: '(min-width: 1024px) 200px, (min-width: 768px) 24vw, 32vw',
  big: '(min-width: 1024px) 400px, (min-width: 768px) 48vw, 64vw',
};

export function Mosaic({
  games,
  wide = false,
  badgeNew = true,
  now,
}: {
  games: Game[];
  wide?: boolean;
  badgeNew?: boolean;
  now: number;
}) {
  return (
    <ul
      className={`grid grid-flow-dense auto-rows-[104px] grid-cols-3 gap-2 md:auto-rows-auto md:gap-3 ${wide ? 'md:grid-cols-6' : 'md:grid-cols-4'}`}
    >
      {games.map((game, index) => {
        const isBig = index === 0 && games.length >= fullMosaic;
        return (
          <li
            key={game.slug}
            data-big={isBig || undefined}
            className={isBig ? 'col-span-2 row-span-2 md:aspect-square' : 'md:aspect-square'}
          >
            <GameTile
              game={game}
              look="mosaic"
              sizes={isBig ? tileSizes.big : tileSizes.small}
              isNew={badgeNew && isAddedThisWeek(game.publishedAt, now)}
            />
          </li>
        );
      })}
    </ul>
  );
}
