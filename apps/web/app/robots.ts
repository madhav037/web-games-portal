import type { MetadataRoute } from 'next';
import { readSiteIndexing } from '../lib/env';
import { robotsRules } from '../lib/seo';

export const dynamic = 'force-dynamic';

export default function robots(): MetadataRoute.Robots {
  return robotsRules(readSiteIndexing(process.env.SITE_INDEXING));
}
