import type { Game } from '@wgp/api-contract';
import Link from 'next/link';
import type { LostGame as LostPath } from '../../lib/game-path';
import { GameTopBar } from '../game/game-top-bar';
import { KeepPlayingSlot } from '../home/keep-playing';
import { Button } from '../ui/button';
import { GameGrid } from '../ui/game-grid';
import { thumbnailAt } from '../ui/game-tile';
import { Icon } from '../ui/icon';
import { Rail, RailTile } from '../ui/rail';
import { SectionHeading } from '../ui/section-heading';
import { SurpriseMe } from './surprise-me';

const gridSize = 12;

export function LostGame({
  lost,
  matches,
  picks,
  surprise,
}: {
  lost: LostPath;
  matches: Game[];
  picks: Game[];
  surprise: Game | undefined;
}) {
  const [closest, ...alsoClose] = matches;
  const shown = new Set(matches.map(({ slug }) => slug));
  const more = picks.filter(({ slug }) => !shown.has(slug)).slice(0, gridSize);
  return (
    <main className="page-container pb-6">
      <GameTopBar />
      <section
        aria-labelledby="game-gone"
        className="rounded-lg bg-stage px-5 py-7 text-white md:px-12 md:py-12"
      >
        <div className="flex flex-wrap items-center gap-x-10 gap-y-6">
          <div className="min-w-0 flex-[1_1_280px]">
            <h1 id="game-gone" className="text-display-xl break-words">
              {lost.title ?? 'This game'} has left the arcade
            </h1>
            <p className="mt-2 font-bold md:text-xl">
              {closest
                ? `The closest game we have is ${closest.title}.`
                : 'We found nothing close, so try one of these.'}
            </p>
            <div className="mt-6 flex flex-wrap items-center gap-3">
              {closest ? (
                <Button variant="sun" size="lg" href={`/game/${closest.slug}`}>
                  <Icon name="play" size={22} className="fill-current" />
                  Play it now
                </Button>
              ) : null}
              <SurpriseMe game={surprise} size="lg" variant={closest ? 'outline' : 'sun'} />
            </div>
          </div>
          {closest ? (
            <Link
              href={`/game/${closest.slug}`}
              tabIndex={-1}
              aria-hidden="true"
              className="relative block min-w-0 flex-[1_1_320px] overflow-hidden rounded-md shadow-float"
            >
              <img
                src={thumbnailAt(closest.thumbnailUrl, 960) ?? closest.thumbnailUrl}
                alt=""
                width={960}
                height={600}
                fetchPriority="high"
                decoding="async"
                className="aspect-[16/10] w-full object-cover"
              />
              <span className="absolute bottom-2.5 left-2.5 px-2.5 pt-1 pb-0.5 text-base tile-label md:text-xl">
                {closest.title}
              </span>
            </Link>
          ) : null}
        </div>
        {alsoClose.length > 0 ? (
          <section aria-labelledby="also-close" className="mt-8 md:mt-10">
            <SectionHeading id="also-close">Also close</SectionHeading>
            <div className="mt-2">
              <Rail>
                {alsoClose.map((game) => (
                  <RailTile key={game.slug} game={game} />
                ))}
              </Rail>
            </div>
          </section>
        ) : null}
      </section>
      <div className="mt-10 md:mt-12">
        {more.length > 0 ? (
          <section aria-labelledby="more-to-play">
            <SectionHeading id="more-to-play">More to play</SectionHeading>
            <div className="mt-3 md:mt-4">
              <GameGrid games={more} aboveTheFold={false} />
            </div>
          </section>
        ) : (
          <KeepPlayingSlot />
        )}
      </div>
    </main>
  );
}
