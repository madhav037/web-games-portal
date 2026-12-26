import type { MetadataRoute } from 'next';
import { apiClient, readAllPages } from '../../../lib/api';
import { gamesLikeSitemap } from '../../../lib/seo';

export const dynamic = 'force-dynamic';

const maxPagesPerRequest = 200;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  return gamesLikeSitemap(
    await readAllPages((cursor) =>
      apiClient().listGamesLikePages({ cursor, limit: maxPagesPerRequest }),
    ),
  );
}
