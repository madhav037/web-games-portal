import type { Metadata } from 'next';
import { GameListing } from '../../components/discovery/game-listing';
import { MoreCategories } from '../../components/discovery/more-categories';
import { VersusPanel } from '../../components/home/two-player-panel';
import { JsonLd } from '../../components/ui/json-ld';
import { countGames, listGamePages, listingPage } from '../../lib/games';
import { pageMetadata, twoPlayerPath } from '../../lib/seo';
import { siteName } from '../../lib/site';
import { listingPageGraph } from '../../lib/structured-data';

// shortcut: rendered on every request so the build needs no running API (catalog reads are cached instead, ADR 0011), revisit page ISR or edge caching at the hosting decision (T9/T16)
export const dynamic = 'force-dynamic';

const title = 'Two players, one screen';

export const metadata: Metadata = pageMetadata({
  path: twoPlayerPath,
  title: `2 player games on one screen: play free on ${siteName}`,
  description: `Play 2 player games side by side on one screen, free in your browser on ${siteName}. Grab a friend: no downloads, no sign-up.`,
});

type Props = { searchParams: Promise<{ page?: string | string[] }> };

export default async function TwoPlayerPage({ searchParams }: Props) {
  const page = listingPage((await searchParams).page);
  const { games, more } = await listGamePages({ sameScreen: true }, page);
  const counted = more ? 'Games' : countGames(games.length);
  return (
    <main className="page-container py-4 md:py-6">
      <JsonLd items={listingPageGraph({ name: title, path: twoPlayerPath }, games)} />
      <header className="mb-4 md:mb-5">
        <h1 className="text-display-xl">{title}</h1>
        <p className="mt-1.5 font-bold text-soft">
          {counted} for two people side by side. Grab a friend.
        </p>
      </header>
      <VersusPanel games={games} size="hero" />
      <section aria-labelledby="all-two-player-games" className="mt-8 md:mt-10">
        <h2 id="all-two-player-games" className="mb-3 text-display-lg md:mb-4">
          {more ? 'All games' : `All ${counted}`}
        </h2>
        <GameListing games={games} more={more} nextHref={`${twoPlayerPath}?page=${page + 1}`} />
      </section>
      <MoreCategories />
    </main>
  );
}
