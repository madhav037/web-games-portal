import { ApiError, type Game, type GameDetail } from '@wgp/api-contract';
import type { Metadata } from 'next';
import { MoreCategories } from '../components/discovery/more-categories';
import { KeepPlayingSlot } from '../components/home/keep-playing';
import { MoodChips } from '../components/home/mood-chips';
import { MosaicSection } from '../components/home/mosaic-section';
import { NewThisWeek } from '../components/home/new-this-week';
import { TodaysPick } from '../components/home/todays-pick';
import { TwoPlayerPanel } from '../components/home/two-player-panel';
import { Button } from '../components/ui/button';
import { EmptyState } from '../components/ui/empty-state';
import { JsonLd } from '../components/ui/json-ld';
import { apiClient, loadOptional } from '../lib/api';
import { countGames } from '../lib/games';
import { isAddedThisWeek } from '../lib/new-games';
import { pageMetadata } from '../lib/seo';
import { siteName } from '../lib/site';
import { homePageGraph } from '../lib/structured-data';
import { twoPlayerSlugs } from '../lib/two-player';

// shortcut: rendered on every request so the build needs no running API (catalog reads are cached instead, ADR 0010), revisit page ISR or edge caching at the hosting decision (T9/T16)
export const dynamic = 'force-dynamic';

export function generateMetadata(): Metadata {
  return pageMetadata({
    path: '/',
    title: `${siteName}: free online games, instant play`,
    description: `Play free browser games instantly on ${siteName}: puzzle, racing, 2 player and more. No downloads, no sign-up.`,
  });
}

const mosaicSize = 9;
const fetchSize = 24;

function takeUnseen(games: Game[], seen: Set<string>): Game[] {
  const fresh = games.filter(({ slug }) => !seen.has(slug)).slice(0, mosaicSize);
  fresh.forEach(({ slug }) => seen.add(slug));
  return fresh;
}

async function todaysPickOrNone(): Promise<GameDetail | null> {
  try {
    return await apiClient().getTodaysPick();
  } catch (error) {
    if (error instanceof ApiError && error.code === 'GAME_NOT_FOUND') return null;
    throw error;
  }
}

export default async function HomePage() {
  const now = new Date();
  const client = apiClient();
  const [pick, newest, picks, teasers, duo, [gameCount]] = await Promise.all([
    todaysPickOrNone(),
    client.listGames({ limit: fetchSize }),
    loadOptional(
      'Our picks',
      async (api) => (await api.listGames({ featured: true, limit: fetchSize })).data,
    ),
    loadOptional(
      'Brain teasers',
      async (api) => (await api.listGames({ tag: 'brain-training', limit: fetchSize })).data,
    ),
    loadOptional('Two-player Games', async (api) => {
      const found = await Promise.allSettled(twoPlayerSlugs.map((slug) => api.getGame(slug)));
      return found
        .flatMap((result) => (result.status === 'fulfilled' ? [result.value] : []))
        .slice(0, 2);
    }),
    loadOptional('The Game count', async (api) => [(await api.getCatalogSummary()).gameCount]),
  ]);

  const structuredData = <JsonLd items={homePageGraph()} />;
  if (!pick) {
    return (
      <main className="page-container py-6">
        {structuredData}
        <h1 className="sr-only">{siteName}</h1>
        <EmptyState title="No games yet">New games are on their way. Check back soon.</EmptyState>
      </main>
    );
  }

  const seen = new Set([pick.slug, ...duo.map(({ slug }) => slug)]);
  const added = newest.data.filter(({ publishedAt }) =>
    isAddedThisWeek(publishedAt, now.getTime()),
  );
  const newThisWeek = takeUnseen(
    [...added.filter(({ featured }) => featured), ...added.filter(({ featured }) => !featured)],
    seen,
  );
  const ourPicks = takeUnseen(picks, seen);
  const brainTeasers = takeUnseen(teasers, seen);
  return (
    <main className="pb-6">
      {structuredData}
      <TodaysPick game={pick} now={now} />
      <div className="page-container">
        <div className="flex flex-wrap items-start gap-x-12 gap-y-6 pt-17 md:gap-y-7 md:pt-22">
          <KeepPlayingSlot className="min-w-0 flex-[999_1_520px]" />
          <div className="min-w-0 flex-[1_1_340px]">
            <MoodChips />
          </div>
        </div>
        <div className="mt-10 md:mt-12">
          <NewThisWeek games={newThisWeek} now={now.getTime()} />
        </div>
        <div className="mt-12 flex flex-wrap gap-10 md:mt-14">
          <TwoPlayerPanel games={duo} />
          <MosaicSection id="our-picks" title="Our picks" games={ourPicks} now={now.getTime()} />
        </div>
        <div className="mt-12 md:mt-14">
          <MosaicSection
            id="brain-teasers"
            title="Brain teasers"
            games={brainTeasers}
            seeAllHref="/tag/brain-training"
            now={now.getTime()}
          />
        </div>
        <MoreCategories title="Categories" />
        <section
          aria-label="More games"
          className="mt-12 flex flex-col items-center gap-3 md:mt-16"
        >
          <Button variant="ink" size="lg" href="/browse">
            Show more games
          </Button>
          {gameCount === undefined ? null : (
            <p className="text-sm font-bold text-soft">{countGames(gameCount)}, every one free</p>
          )}
        </section>
      </div>
    </main>
  );
}
