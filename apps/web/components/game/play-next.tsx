import type { SimilarGame } from '@wgp/api-contract';
import { GameTile } from '../ui/game-tile';

const nextTileSizes = '(min-width: 1024px) 150px, (min-width: 640px) 31vw, 46vw';

export function PlayNext({ games, wide = false }: { games: SimilarGame[]; wide?: boolean }) {
  if (games.length === 0) return null;
  return (
    <section aria-labelledby="play-next" className={`mt-6.5 min-w-0 ${wide ? '' : 'lg:mt-0'}`}>
      <h2 id="play-next" className="mb-2.5 text-display-lg lg:mb-3.5">
        Play next
      </h2>
      <ul
        className={`grid grid-cols-2 gap-x-3 gap-y-4 sm:grid-cols-3 ${wide ? '' : 'lg:flex lg:flex-col lg:gap-3.5'}`}
      >
        {games.map((game) => (
          <li key={game.slug}>
            <GameTile game={game} look="next" category={game.category} sizes={nextTileSizes} />
          </li>
        ))}
      </ul>
    </section>
  );
}
