import 'reflect-metadata';
import { Type, plainToInstance } from 'class-transformer';
import {
  ArrayNotEmpty,
  IsArray,
  IsBoolean,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUrl,
  ValidateNested,
  validateSync,
} from 'class-validator';

const httpsUrl = { protocols: ['https'], require_protocol: true };

class ScreenOrientation {
  @IsBoolean()
  horizontal!: boolean;

  @IsBoolean()
  vertical!: boolean;
}

export class PlaygamaEntry {
  @IsString()
  @IsNotEmpty()
  id!: string;

  @IsString()
  @IsNotEmpty()
  slug!: string;

  @IsString()
  @IsNotEmpty()
  title!: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsString()
  howToPlayText?: string;

  @IsUrl(httpsUrl)
  gameURL!: string;

  @IsArray()
  @ArrayNotEmpty()
  @IsUrl(httpsUrl, { each: true })
  images!: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  genres?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  mobileReady?: string[];

  @IsOptional()
  @IsIn(['Yes', 'No'])
  inGamePurchases?: string;

  @IsOptional()
  @ValidateNested()
  @Type(() => ScreenOrientation)
  screenOrientation?: ScreenOrientation;
}

export function validPlaygamaEntry(raw: unknown): PlaygamaEntry | undefined {
  if (typeof raw !== 'object' || raw === null) {
    return undefined;
  }
  const entry = plainToInstance(PlaygamaEntry, raw);
  return validateSync(entry).length === 0 ? entry : undefined;
}

export function feedEntryId(raw: unknown): string | undefined {
  if (typeof raw !== 'object' || raw === null || !('id' in raw)) {
    return undefined;
  }
  return typeof raw.id === 'string' || typeof raw.id === 'number' ? String(raw.id) : undefined;
}

export type CatalogSource = () => Promise<readonly unknown[]>;

export const PLAYGAMA_EXPORT_URL =
  'https://widgets.playgama.com/api/v1/partner/export/catalogue/games';

const pageSize = 1000;

export function playgamaCatalogSource(url = PLAYGAMA_EXPORT_URL): CatalogSource {
  return async () => {
    const entries: unknown[] = [];
    const seenIds = new Set<string>();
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
      const page: unknown = await response.json();
      if (
        typeof page !== 'object' ||
        page === null ||
        !('games' in page) ||
        !Array.isArray(page.games) ||
        !('totalCount' in page) ||
        typeof page.totalCount !== 'number' ||
        !Number.isInteger(page.totalCount)
      ) {
        throw new Error(`Playgama export sent an unexpected page at offset ${offset}`);
      }
      totalCount = page.totalCount;
      if (page.games.length === 0 && offset < totalCount) {
        throw new Error(`Playgama export stopped at ${offset} of ${totalCount} games`);
      }
      for (const entry of page.games as unknown[]) {
        const id = feedEntryId(entry);
        if (id !== undefined && seenIds.has(id)) {
          continue;
        }
        if (id !== undefined) {
          seenIds.add(id);
        }
        entries.push(entry);
      }
      offset += page.games.length;
    }
    return entries;
  };
}
