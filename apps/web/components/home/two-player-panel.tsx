import type { Game } from '@wgp/api-contract';
import Link from 'next/link';
import { twoPlayerPath } from '../../lib/seo';
import { soundFontVariable } from '../../lib/sound-font';
import { thumbnailSrcSet } from '../ui/game-tile';
import { SectionHeading } from '../ui/section-heading';
import { SectionSubline } from '../ui/section-subline';
import { SeeAll } from '../ui/see-all';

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

const heights = { section: 'md:h-78', hero: 'md:h-90' };

export function VersusPanel({
  games: [first, second],
  size,
}: {
  games: Game[];
  size: keyof typeof heights;
}) {
  if (!first || !second) return null;
  return (
    <div
      role="group"
      aria-label="Player 1 versus Player 2"
      className={`relative grid h-53.5 grid-cols-2 overflow-hidden rounded-lg border-heavy border-ink bg-stage ${heights[size]} ${soundFontVariable}`}
    >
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
  );
}

export function TwoPlayerPanel({ games }: { games: Game[] }) {
  if (games.length < 2) return null;
  return (
    <section aria-labelledby="two-players" className="min-w-0 flex-[1_1_380px]">
      <SectionHeading id="two-players" action={<SeeAll href={twoPlayerPath} />}>
        Two players, one screen
      </SectionHeading>
      <SectionSubline>Grab a friend and play side by side.</SectionSubline>
      <VersusPanel games={games} size="section" />
    </section>
  );
}
