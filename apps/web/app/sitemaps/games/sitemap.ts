import type { MetadataRoute } from 'next';
import { apiClient, readAllPages } from '../../../lib/api';
import { maxGamesPerRequest } from '../../../lib/games';
import { gameSitemap } from '../../../lib/seo';

export const dynamic = 'force-dynamic';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  // shortcut: one Games sitemap holds at most 50,000 URLs, split it with generateSitemaps when the catalog nears that size
  const games = await readAllPages((cursor) =>
    apiClient().listGames({ cursor, limit: maxGamesPerRequest }),
  );
  return gameSitemap(games);
}
