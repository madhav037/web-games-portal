import type { Game } from '@wgp/api-contract';
import Link from 'next/link';
import type { LostPath } from '../../lib/game-path';
import { GameTopBar } from '../game/game-top-bar';
import { LazyKeepPlayingSlot } from '../home/lazy-keep-playing-slot';
import { Button } from '../ui/button';
import { GameGrid } from '../ui/game-grid';
import { thumbnailAt } from '../ui/game-tile';
import { Icon } from '../ui/icon';
import { Rail } from '../ui/rail';
import { RailTile } from '../ui/rail-tile';
import { SectionHeading } from '../ui/section-heading';
import { StagePanel } from './stage-panel';
import { SurpriseMe } from './surprise-me';

const gridSize = 12;
export const closeMatchCount = 7;
export const pickCount = gridSize + closeMatchCount;

export function LostGame({
  lost,
  matches,
  picks,
  surprise,
  gameBar,
}: {
  lost: LostPath;
  matches: Game[];
  picks: Game[];
  surprise: Game | undefined;
  gameBar: boolean;
}) {
  const [closest, ...alsoClose] = matches;
  const shown = new Set(matches.map(({ slug }) => slug));
  const more = picks.filter(({ slug }) => !shown.has(slug)).slice(0, gridSize);
  return (
    <main className="page-container pb-6">
      {gameBar ? <GameTopBar /> : null}
      <StagePanel
        id="game-gone"
        title={`${lost.title ?? 'This game'} has left the arcade`}
        message={
          closest
            ? `The closest game we have is ${closest.title}.`
            : 'We found nothing close, so try one of these.'
        }
        actions={
          <>
            {closest ? (
              <Button variant="sun" size="lg" href={`/game/${closest.slug}`}>
                <Icon name="play" size={22} className="fill-current" />
                Play it now
              </Button>
            ) : null}
            <SurpriseMe game={surprise} size="lg" variant={closest ? 'outline' : 'sun'} />
          </>
        }
        aside={
          closest ? (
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
          ) : null
        }
      >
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
      </StagePanel>
      <div className="mt-10 md:mt-12">
        {more.length > 0 ? (
          <section aria-labelledby="more-to-play">
            <SectionHeading id="more-to-play">More to play</SectionHeading>
            <div className="mt-3 md:mt-4">
              <GameGrid games={more} aboveTheFold={false} />
            </div>
          </section>
        ) : (
          <LazyKeepPlayingSlot />
        )}
      </div>
    </main>
  );
}
