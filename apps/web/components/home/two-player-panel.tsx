import type { Game } from '@wgp/api-contract';
import Link from 'next/link';
import { soundFontVariable } from '../../lib/sound-font';
import { thumbnailSrcSet } from '../ui/game-tile';

const sides = {
  p1: {
    link: '-mr-5.5 bg-tomato [clip-path:polygon(0_0,100%_0,calc(100%-44px)_100%,0_100%)] md:-mr-7.5 md:[clip-path:polygon(0_0,100%_0,calc(100%-60px)_100%,0_100%)]',
    mark: 'top-2.5 left-2.5 bg-tomato text-on-brand md:top-3.5 md:left-3.5',
    title: 'bottom-2.5 left-2.5 md:bottom-3.5 md:left-3.5',
  },
  p2: {
    link: '-ml-5.5 bg-cobalt text-right [clip-path:polygon(44px_0,100%_0,100%_100%,0_100%)] md:-ml-7.5 md:[clip-path:polygon(60px_0,100%_0,100%_100%,0_100%)]',
    mark: 'top-2.5 right-2.5 bg-cobalt text-white md:top-3.5 md:right-3.5',
    title: 'right-2.5 bottom-2.5 md:right-3.5 md:bottom-3.5',
  },
};

export function TwoPlayerPanel({ games: [first, second] }: { games: Game[] }) {
  if (!first || !second) return null;
  return (
    <section
      aria-labelledby="two-players"
      className={`min-w-0 flex-[1_1_380px] ${soundFontVariable}`}
    >
      <h2 id="two-players" className="text-display-lg">
        Two players, one screen
      </h2>
      <p className="mt-1 mb-3 text-sm font-bold text-soft md:mt-1.5 md:mb-4 md:text-base">
        Grab a friend and play side by side.
      </p>
      <div className="relative grid h-53.5 grid-cols-2 overflow-hidden rounded-lg border-heavy border-ink bg-stage md:h-78">
        {(
          [
            ['p1', first],
            ['p2', second],
          ] as const
        ).map(([side, game]) => (
          <Link
            key={game.slug}
            href={`/game/${game.slug}`}
            className={`group relative overflow-hidden focus-visible:outline-none focus-visible:after:absolute focus-visible:after:inset-2 focus-visible:after:focus-ring ${sides[side].link}`}
          >
            <img
              src={game.thumbnailUrl}
              srcSet={thumbnailSrcSet(game.thumbnailUrl)}
              sizes="(min-width: 1024px) 300px, 50vw"
              alt=""
              loading="lazy"
              decoding="async"
              className="absolute inset-0 size-full object-cover transition-transform duration-500 motion-safe:group-hover:scale-107"
            />
            <span
              aria-hidden="true"
              className={`absolute rounded-sm px-2 font-sound text-2xl tracking-wide md:text-3xl ${sides[side].mark}`}
            >
              {side.toUpperCase()}
            </span>
            <span
              className={`absolute line-clamp-2 max-w-[70%] px-2.5 pt-1 pb-0.5 text-base tile-label md:text-lg ${sides[side].title}`}
            >
              {game.title}
            </span>
          </Link>
        ))}
        <span
          aria-hidden="true"
          className="absolute top-1/2 left-1/2 -translate-1/2 -rotate-7 rounded-md border-heavy border-on-brand px-3 pt-0.5 font-sound text-3xl tracking-wide sun-surface shadow-press md:px-4 md:pt-1 md:text-4xl"
        >
          VS
        </span>
      </div>
    </section>
  );
}
