export function readApiBaseUrl(value: string | undefined): string {
  if (!value || !URL.canParse(value) || !/^https?:$/.test(new URL(value).protocol)) {
    throw new Error(
      `API_BASE_URL must be an http(s) URL such as http://localhost:3001 (see apps/web/.env.example), got: ${value === undefined ? 'nothing' : JSON.stringify(value)}`,
    );
  }
  return value;
}

const defaultCatalogRevalidateSeconds = 600;

export function readCatalogRevalidateSeconds(value: string | undefined): number {
  if (value === undefined) return defaultCatalogRevalidateSeconds;
  if (!/^[1-9]\d*$/.test(value)) {
    throw new Error(
      `CATALOG_REVALIDATE_SECONDS must be a whole number of seconds, at least 1 (default ${defaultCatalogRevalidateSeconds}), got: ${JSON.stringify(value)}`,
    );
  }
  return Number(value);
}
