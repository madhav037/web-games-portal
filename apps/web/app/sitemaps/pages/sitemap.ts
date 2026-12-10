import type { MetadataRoute } from 'next';
import { apiClient, readAllPages } from '../../../lib/api';
import { listCategories } from '../../../lib/categories';
import { pageSitemap } from '../../../lib/seo';

export const dynamic = 'force-dynamic';

const maxTagsPerRequest = 500;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [categories, tags] = await Promise.all([
    listCategories(),
    readAllPages((cursor) => apiClient().listTags({ cursor, limit: maxTagsPerRequest })),
  ]);
  return pageSitemap(categories, tags);
}
