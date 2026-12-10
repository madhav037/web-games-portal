import type { CategorySummary } from '@wgp/api-contract';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { GameListing } from '../../../components/discovery/game-listing';
import { ListingHeader } from '../../../components/discovery/listing-header';
import { MoreCategories } from '../../../components/discovery/more-categories';
import { Button } from '../../../components/ui/button';
import { JsonLd } from '../../../components/ui/json-ld';
import { listCategories } from '../../../lib/categories';
import { categoryLooks } from '../../../lib/category-looks';
import { listGamePages, listingPage } from '../../../lib/games';
import { pageMetadata, twoPlayerPath } from '../../../lib/seo';
import { siteName } from '../../../lib/site';
import { listingPageGraph } from '../../../lib/structured-data';

// shortcut: rendered on every request so the build needs no running API (catalog reads are cached instead, ADR 0011), revisit page ISR or edge caching at the hosting decision (T9/T16)
export const dynamic = 'force-dynamic';

type Props = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ page?: string | string[] }>;
};

async function findCategory(slug: string): Promise<CategorySummary> {
  return (await listCategories()).find((category) => category.slug === slug) ?? notFound();
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug, name } = await findCategory((await params).slug);
  return pageMetadata({
    path: `/category/${slug}`,
    title: `${name} games: play free on ${siteName}`,
    description: `Play ${name.toLowerCase()} games free in your browser on ${siteName}. No downloads, no sign-up.`,
  });
}

export default async function CategoryPage({ params, searchParams }: Props) {
  const { slug } = await params;
  const page = listingPage((await searchParams).page);
  const category = await findCategory(slug);
  const { games, more } = await listGamePages({ category: category.slug }, page);
  return (
    <main className="page-container py-4 md:py-6">
      <JsonLd
        items={listingPageGraph({ name: category.name, path: `/category/${category.slug}` }, games)}
      />
      <ListingHeader
        title={category.name}
        gameCount={category.gameCount}
        look={categoryLooks[category.slug]}
      />
      {category.slug === '2-player-multiplayer' ? (
        <p className="mb-5 md:mb-6">
          <Button variant="outline" href={twoPlayerPath}>
            Two players, one screen: games to play side by side
          </Button>
        </p>
      ) : null}
      <GameListing games={games} more={more} nextHref={`/category/${slug}?page=${page + 1}`} />
      <MoreCategories except={category.slug} />
    </main>
  );
}
