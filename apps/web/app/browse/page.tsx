import type { Metadata } from 'next';
import { CategoryBlocks } from '../../components/discovery/category-blocks';
import { GameListing } from '../../components/discovery/game-listing';
import { ListingHeader } from '../../components/discovery/listing-header';
import { SectionHeading } from '../../components/ui/section-heading';
import { apiClient } from '../../lib/api';
import { listCategories } from '../../lib/categories';
import { listGamePages, listingPage } from '../../lib/games';
import { pageMetadata } from '../../lib/seo';
import { siteName } from '../../lib/site';

// shortcut: rendered on every request so the build needs no running API (catalog reads are cached instead, ADR 0010), revisit page ISR or edge caching at the hosting decision (T9/T16)
export const dynamic = 'force-dynamic';

export function generateMetadata(): Metadata {
  return pageMetadata({
    path: '/browse',
    title: `All games: play free on ${siteName}`,
    description: `Every game on ${siteName}, free in your browser. Pick a category or scroll the newest.`,
  });
}

type Props = { searchParams: Promise<{ page?: string | string[] }> };

export default async function BrowsePage({ searchParams }: Props) {
  const page = listingPage((await searchParams).page);
  const [categories, { gameCount }, { games, more }] = await Promise.all([
    listCategories(),
    apiClient().getCatalogSummary(),
    listGamePages({}, page),
  ]);
  return (
    <main className="page-container py-4 md:py-6">
      <ListingHeader title="All games" gameCount={gameCount} />
      <section aria-labelledby="categories" className="mb-10 md:mb-12">
        <SectionHeading id="categories">Categories</SectionHeading>
        <div className="mt-4">
          <CategoryBlocks categories={categories} />
        </div>
      </section>
      <section aria-labelledby="newest">
        <SectionHeading id="newest">Newest first</SectionHeading>
        <div className="mt-4">
          <GameListing games={games} more={more} nextHref={`/browse?page=${page + 1}`} />
        </div>
      </section>
    </main>
  );
}
