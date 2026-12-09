import {
  readApiBaseUrl,
  readCatalogRevalidateSeconds,
  readIndexNowKey,
  readRevalidateSecret,
  readSiteIndexing,
  readSiteUrl,
} from './lib/env';

export function exitOnInvalidConfig(): void {
  try {
    readApiBaseUrl(process.env.API_BASE_URL);
    readCatalogRevalidateSeconds(process.env.CATALOG_REVALIDATE_SECONDS);
    readSiteUrl(process.env.SITE_URL);
    readSiteIndexing(process.env.SITE_INDEXING);
    readIndexNowKey(process.env.INDEXNOW_KEY);
    if (!readRevalidateSecret(process.env.REVALIDATE_SECRET)) {
      console.warn(
        'REVALIDATE_SECRET is not set, so POST /api/revalidate refuses every call and pages refresh only every CATALOG_REVALIDATE_SECONDS',
      );
    }
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  }
}
