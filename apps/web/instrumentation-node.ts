import {
  readApiBaseUrl,
  readCatalogRevalidateSeconds,
  readSiteIndexing,
  readSiteUrl,
} from './lib/env';

export function exitOnInvalidConfig(): void {
  try {
    readApiBaseUrl(process.env.API_BASE_URL);
    readCatalogRevalidateSeconds(process.env.CATALOG_REVALIDATE_SECONDS);
    readSiteUrl(process.env.SITE_URL);
    readSiteIndexing(process.env.SITE_INDEXING);
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  }
}
