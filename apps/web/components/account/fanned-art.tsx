import type { Game } from '@wgp/api-contract';
import { type GameArtFields, gameArt } from '../../lib/thumbnails';

export type FanGame = Pick<Game, 'slug'> & GameArtFields;

const tilts = ['-rotate-8', '', 'translate-y-1 rotate-7'];

const sizes = {
  sm: { image: 'w-18 -mx-2', sizes: '72px', widths: [160, 240] },
  lg: { image: 'w-[32%] -mx-[2%]', sizes: '(min-width: 768px) 190px, 30vw', widths: [240, 384] },
};

export function FannedArt({ games, size = 'sm' }: { games: FanGame[]; size?: keyof typeof sizes }) {
  const look = sizes[size];
  return (
    <div aria-hidden="true" className="flex justify-center py-1.5">
      {games.slice(0, 3).map((game, index) => (
        <img
          key={game.slug}
          {...gameArt(game, { square: true, widths: look.widths })}
          sizes={look.sizes}
          alt=""
          width={240}
          height={240}
          decoding="async"
          className={`aspect-square rounded-md border-heavy border-white bg-skeleton object-cover shadow-lift ${look.image} ${tilts[index]}`}
        />
      ))}
    </div>
  );
}
