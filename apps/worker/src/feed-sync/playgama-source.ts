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

export type CatalogSource = () => Promise<readonly unknown[]>;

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
