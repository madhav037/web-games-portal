export interface PlaygamaEntry {
  id: string;
  slug: string;
  title: string;
  description?: string;
  howToPlayText?: string;
  gameURL: string;
  images: string[];
  mobileReady?: string[];
  inGamePurchases?: string;
  screenOrientation?: { horizontal: boolean; vertical: boolean };
}

export type CatalogSource = () => Promise<PlaygamaEntry[]>;

export const PLAYGAMA_EXPORT_URL =
  'https://widgets.playgama.com/api/v1/partner/export/catalogue/games';

const pageSize = 1000;

export function playgamaCatalogSource(url = PLAYGAMA_EXPORT_URL): CatalogSource {
  return async () => {
    const entries = new Map<string, PlaygamaEntry>();
    let offset = 0;
    let totalCount = Infinity;
    while (offset < totalCount) {
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          pagination: { limit: pageSize, offset },
          sort: { type: 'created_at' },
        }),
        signal: AbortSignal.timeout(60_000),
      });
      if (!response.ok) {
        throw new Error(`Playgama export answered HTTP ${response.status} at offset ${offset}`);
      }
      const page = (await response.json()) as { games: PlaygamaEntry[]; totalCount: number };
      if (!Array.isArray(page.games) || !Number.isInteger(page.totalCount)) {
        throw new Error(`Playgama export sent an unexpected page at offset ${offset}`);
      }
      if (page.games.length === 0) {
        break;
      }
      for (const entry of page.games) {
        if (!entries.has(entry.id)) {
          entries.set(entry.id, entry);
        }
      }
      offset += page.games.length;
      totalCount = page.totalCount;
    }
    return [...entries.values()];
  };
}
