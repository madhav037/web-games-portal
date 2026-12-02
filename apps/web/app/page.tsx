import { Suspense, type ReactNode } from 'react';
import { KeepPlayingSlot } from '../components/home/keep-playing';
import { EmptyState } from '../components/ui/empty-state';
import { GameGrid, GameGridSkeleton } from '../components/ui/game-grid';
import { SectionHeading } from '../components/ui/section-heading';
import { apiClient } from '../lib/api';
import { siteName } from '../lib/site';

// shortcut: rendered on every request so the build needs no running API, spec 6 switches to ISR
export const dynamic = 'force-dynamic';

export default function HomePage() {
  return (
    <main className="page-container py-6">
      <h1 className="sr-only">{siteName}</h1>
      <div className="mb-8">
        <KeepPlayingSlot />
      </div>
      <Suspense
        fallback={
          <AllGamesSection busy>
            <GameGridSkeleton />
          </AllGamesSection>
        }
      >
        <AllGames />
      </Suspense>
    </main>
  );
}

function AllGamesSection({ busy, children }: { busy?: boolean; children: ReactNode }) {
  return (
    <section aria-labelledby="all-games" aria-busy={busy} className="flex flex-col gap-4">
      <SectionHeading id="all-games">All games</SectionHeading>
      {children}
    </section>
  );
}

async function AllGames() {
  // shortcut: shows only the first page (24 Games), spec 4 brings rows and more Games per page
  const { data: games } = await apiClient().listGames();
  return (
    <AllGamesSection>
      {games.length === 0 ? (
        <EmptyState title="No games yet">New games are on their way. Check back soon.</EmptyState>
      ) : (
        <GameGrid games={games} />
      )}
    </AllGamesSection>
  );
}
