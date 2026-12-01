import { Suspense } from 'react';
import { EmptyState } from '../components/ui/empty-state';
import { GameGrid, GameGridSkeleton } from '../components/ui/game-grid';
import { SectionHeading } from '../components/ui/section-heading';
import { apiClient } from '../lib/api';
import { siteName } from '../lib/site';

// shortcut: rendered on every request so the build needs no running API, spec 6 switches to ISR
export const dynamic = 'force-dynamic';

export default function HomePage() {
  return (
    <main className="mx-auto box-content max-w-page px-4 py-6 md:px-[max(4vw,--spacing(4))]">
      <h1 className="text-display-xl">{siteName}</h1>
      <section aria-labelledby="all-games" className="mt-8 flex flex-col gap-4">
        <SectionHeading id="all-games">All games</SectionHeading>
        <Suspense fallback={<GameGridSkeleton />}>
          <AllGames />
        </Suspense>
      </section>
    </main>
  );
}

async function AllGames() {
  // shortcut: shows only the first page (24 Games), spec 4 brings rows and more Games per page
  const { data: games } = await apiClient().listGames();
  if (games.length === 0) {
    return (
      <EmptyState title="No games yet">New games are on their way. Check back soon.</EmptyState>
    );
  }
  return <GameGrid games={games} />;
}
