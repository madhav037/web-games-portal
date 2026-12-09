import type { MetadataRoute } from 'next';
import { apiClient, readAllPages } from '../lib/api';
import { listCategories } from '../lib/categories';
import { maxGamesPerRequest } from '../lib/games';
import { gameSitemap, pageSitemap, sitemapIds } from '../lib/seo';

export const dynamic = 'force-dynamic';

const maxTagsPerRequest = 500;

export function generateSitemaps() {
  return sitemapIds.map((id) => ({ id }));
}

export default async function sitemap({
  id,
}: {
  id: Promise<string>;
}): Promise<MetadataRoute.Sitemap> {
  if ((await id) === 'games') {
    // shortcut: one Games sitemap holds at most 50,000 URLs, split it by cursor ranges when the catalog nears that size
    const games = await readAllPages((cursor) =>
      apiClient().listGames({ cursor, limit: maxGamesPerRequest }),
    );
    return gameSitemap(games);
  }
  const [categories, tags] = await Promise.all([
    listCategories(),
    readAllPages((cursor) => apiClient().listTags({ cursor, limit: maxTagsPerRequest })),
  ]);
  return pageSitemap(categories, tags);
}
