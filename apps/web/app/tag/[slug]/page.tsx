import { ApiError, type Tag } from '@wgp/api-contract';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { GameListing } from '../../../components/discovery/game-listing';
import { ListingHeader } from '../../../components/discovery/listing-header';
import { MoreCategories } from '../../../components/discovery/more-categories';
import { JsonLd } from '../../../components/ui/json-ld';
import { apiClient } from '../../../lib/api';
import { listGamePages, listingPage } from '../../../lib/games';
import { isIndexableTag, pageMetadata } from '../../../lib/seo';
import { siteName } from '../../../lib/site';
import { listingPageGraph } from '../../../lib/structured-data';

// shortcut: rendered on every request so the build needs no running API (catalog reads are cached instead, ADR 0011), revisit page ISR or edge caching at the hosting decision (T9/T16)
export const dynamic = 'force-dynamic';

type Props = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ page?: string | string[] }>;
};

const findTag = cache(async (slug: string): Promise<Tag> =>
  apiClient()
    .getTag(slug)
    .catch((error: unknown) => {
      if (error instanceof ApiError && error.code === 'TAG_NOT_FOUND') notFound();
      throw error;
    }),
);

const titleOf = ({ name }: Tag) => `${name.charAt(0).toUpperCase()}${name.slice(1)} games`;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const tag = await findTag((await params).slug);
  return pageMetadata({
    path: `/tag/${tag.slug}`,
    title: `${titleOf(tag)}: play free on ${siteName}`,
    description: `Play ${tag.name} games free in your browser on ${siteName}. No downloads, no sign-up.`,
    indexable: isIndexableTag(tag),
  });
}

export default async function TagPage({ params, searchParams }: Props) {
  const { slug } = await params;
  const page = listingPage((await searchParams).page);
  const tag = await findTag(slug);
  const { games, more } = await listGamePages({ tag: tag.slug }, page);
  return (
    <main className="page-container py-4 md:py-6">
      <JsonLd items={listingPageGraph({ name: titleOf(tag), path: `/tag/${tag.slug}` }, games)} />
      <ListingHeader title={titleOf(tag)} gameCount={tag.gameCount} />
      <GameListing games={games} more={more} nextHref={`/tag/${slug}?page=${page + 1}`} />
      <MoreCategories />
    </main>
  );
}
