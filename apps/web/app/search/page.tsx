import type { Metadata } from 'next';
import { MoreCategories } from '../../components/discovery/more-categories';
import { SearchField } from '../../components/layout/search-field';
import { EmptyState } from '../../components/ui/empty-state';
import { GameGrid } from '../../components/ui/game-grid';
import { SectionHeading } from '../../components/ui/section-heading';
import { countGames } from '../../lib/games';
import { apiClient, uncachedApiClient } from '../../lib/api';
import { pageMetadata } from '../../lib/seo';
import { siteName } from '../../lib/site';

export const dynamic = 'force-dynamic';

export function generateMetadata(): Metadata {
  return pageMetadata({
    path: '/search',
    title: `Search games: ${siteName}`,
    description: `Search every free game on ${siteName} by name.`,
    indexable: false,
  });
}

const maxQueryLength = 100;
const resultCount = 48;
const suggestionCount = 12;

type Props = { searchParams: Promise<{ q?: string | string[] }> };

export default async function SearchPage({ searchParams }: Props) {
  const raw = (await searchParams).q;
  const typed = (typeof raw === 'string' ? raw : '').replaceAll('\u0000', '').trim();
  const q = Array.from(typed).slice(0, maxQueryLength).join('').trim();
  const games = q ? (await uncachedApiClient().searchGames({ q, limit: resultCount })).data : [];
  const suggestions =
    q && games.length === 0 ? (await apiClient().listGames({ limit: suggestionCount })).data : [];
  return (
    <main className="page-container py-4 md:py-6">
      <h1 className="text-display-xl">{q ? `Results for “${q}”` : 'Search games'}</h1>
      <SearchField defaultValue={q} autoFocus={!q} className="mt-4 mb-6 max-w-140" />
      {q && games.length > 0 ? (
        <section aria-label="Results">
          <p className="mb-4 font-bold text-soft">
            {games.length === resultCount
              ? `Top ${countGames(resultCount)}`
              : countGames(games.length)}{' '}
            found
          </p>
          <GameGrid games={games} />
        </section>
      ) : null}
      {q && games.length === 0 ? (
        <>
          <EmptyState title={`No games match “${q}”`}>
            Check the spelling, or try one of these.
          </EmptyState>
          {suggestions.length > 0 ? (
            <section aria-labelledby="new-to-try" className="mt-10">
              <SectionHeading id="new-to-try">New games to try</SectionHeading>
              <div className="mt-4">
                <GameGrid games={suggestions} aboveTheFold={false} />
              </div>
            </section>
          ) : null}
        </>
      ) : null}
      <MoreCategories title={q ? 'More categories' : 'Categories'} />
    </main>
  );
}
