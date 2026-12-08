'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { CSSProperties, ReactNode } from 'react';
import { categoryLooks } from '../../lib/category-looks';
import { moods } from '../../lib/moods';
import { useRecentGames } from '../../lib/use-recent-games';
import { MoodChips } from '../home/mood-chips';
import { Button } from '../ui/button';
import { GameGrid } from '../ui/game-grid';
import { GameTile } from '../ui/game-tile';
import { Icon } from '../ui/icon';
import { Rail } from '../ui/rail';
import { SectionHeading } from '../ui/section-heading';

export function RecentGamesOr({
  look,
  heading = 'Keep playing',
  fallback,
}: {
  look: 'grid' | 'rail';
  heading?: string;
  fallback: ReactNode;
}) {
  const games = useRecentGames();
  if (games === null) return null;
  if (games.length === 0) return fallback;
  return (
    <section aria-labelledby="proto-recent">
      <SectionHeading id="proto-recent">{heading}</SectionHeading>
      <div className="mt-3 md:mt-4">
        {look === 'grid' ? (
          <GameGrid games={games.slice(0, 12)} />
        ) : (
          <Rail>
            {games.slice(0, 8).map((game) => (
              <li key={game.slug} className="w-28 shrink-0 md:w-36">
                <GameTile game={game} look="square" sizes="(min-width: 768px) 144px, 112px" />
              </li>
            ))}
          </Rail>
        )}
      </div>
    </section>
  );
}

export function MoodDoors() {
  return (
    <ul className="grid grid-cols-2 gap-3 md:grid-cols-3 md:gap-4">
      {moods.map(({ label, href, look }) => {
        const { colour, icon } = categoryLooks[look];
        return (
          <li key={href}>
            <Link
              href={href}
              style={{ '--cat': colour } as CSSProperties}
              className="flex min-h-23 flex-col justify-between gap-2 rounded-lg bg-(--cat) p-3 text-on-brand motion-lift motion-press motion-press-tile md:min-h-28 md:p-4"
            >
              <Icon name={icon} size={24} />
              <span className="font-display text-lg leading-[1.05] font-bold md:text-display-sm">
                {label}
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

function ErrorVariantA({ retry }: { retry: () => void }) {
  return (
    <main className="page-container py-4 md:py-6">
      <section className="flex flex-wrap items-center justify-between gap-x-6 gap-y-4 rounded-lg bg-panel p-4 shadow-lift md:p-6">
        <div className="min-w-0 flex-[1_1_260px]">
          <h1 className="text-display-lg">This page didn’t load</h1>
          <p className="mt-1.5 text-soft">
            Something broke on our side. Try again, or play a game you know.
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <Button variant="ink" onClick={retry}>
            Try again
          </Button>
          <Button variant="outline" href="/">
            Home
          </Button>
        </div>
      </section>
      <div className="mt-8 md:mt-10">
        <RecentGamesOr look="grid" fallback={<MoodChips />} />
      </div>
    </main>
  );
}

function ErrorVariantB({ retry }: { retry: () => void }) {
  return (
    <main className="page-container py-4 md:py-6">
      <section className="rounded-xl bg-stage px-5 py-7 text-white md:px-10 md:py-11">
        <h1 className="text-display-xl">Hit a snag</h1>
        <p className="mt-2 max-w-[40ch] font-bold md:text-xl">
          This page didn’t load. It’s on our side, and it usually clears in a moment.
        </p>
        <div className="mt-6 flex flex-wrap items-center gap-3">
          <Button variant="sun" size="lg" onClick={retry}>
            Try again
          </Button>
          <Button variant="outline" size="lg" href="/">
            <Icon name="home" size={22} />
            Home
          </Button>
        </div>
        <div className="mt-9 md:mt-11">
          <RecentGamesOr look="rail" heading="Jump back in" fallback={null} />
        </div>
      </section>
      <div className="mt-8 md:mt-10">
        <MoodChips />
      </div>
    </main>
  );
}

function ErrorVariantC({ retry }: { retry: () => void }) {
  return (
    <main className="page-container py-4 md:py-6">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
        <div className="min-w-0 flex-[1_1_300px]">
          <h1 className="text-display-xl">This page didn’t load</h1>
          <p className="mt-2 text-soft">
            It’s on our side. Pick a mood and we’ll try again from there.
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <Button variant="ink" onClick={retry}>
            Try again
          </Button>
          <Button variant="outline" href="/">
            Home
          </Button>
        </div>
      </div>
      <nav aria-label="Moods" className="mt-6 md:mt-8">
        <MoodDoors />
      </nav>
      <div className="mt-10 md:mt-12">
        <RecentGamesOr look="rail" fallback={null} />
      </div>
    </main>
  );
}

const errorVariants = { A: ErrorVariantA, B: ErrorVariantB, C: ErrorVariantC };

export function ErrorCase({ variant }: { variant: keyof typeof errorVariants }) {
  const router = useRouter();
  const Variant = errorVariants[variant];
  return <Variant retry={() => router.refresh()} />;
}
