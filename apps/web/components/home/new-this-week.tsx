import type { Game } from '@wgp/api-contract';
import Link from 'next/link';
import { Mosaic } from '../ui/mosaic';

export function NewThisWeek({ games, now }: { games: Game[]; now: number }) {
  if (games.length === 0) return null;
  return (
    <section aria-labelledby="new-this-week" className="-mx-4 md:mx-0">
      <div className="rounded-t-xl bg-cobalt px-3 pt-5.5 pb-3.5 text-white md:px-6 md:pt-7.5 md:pb-6">
        <div className="px-1 pb-3.5 md:flex md:items-baseline md:gap-4.5 md:pb-4.5">
          <h2 id="new-this-week" className="text-display-xl">
            New this week
          </h2>
          <p className="mt-1 text-sm font-bold md:mt-0 md:text-base">Added in the last 7 days</p>
        </div>
        <Mosaic games={games} wide badgeNew={false} now={now} />
      </div>
      <Link
        href="/browse"
        className="flex min-h-12 items-center justify-center rounded-b-xl bg-cobalt font-extrabold text-white"
      >
        See all new games
      </Link>
    </section>
  );
}
