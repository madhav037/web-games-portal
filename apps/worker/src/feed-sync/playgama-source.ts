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
  ValidateNested,
  validateSync,
} from 'class-validator';
import type { GameOrientation } from '@wgp/db';
import { categorySlugs } from './categories.js';
import {
  addUnseen,
  type CatalogSource,
  type FeedAdapter,
  type FeedOwnedFields,
  IsHttpsUrl,
  swipeFeedFields,
  withSearchParam,
} from './feed-adapter.js';
import { filterReason, isSameScreenTwoPlayer, tagSlugs } from './filters.js';

export const PLAYGAMA = 'Playgama';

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

  @IsHttpsUrl()
  gameURL!: string;

  @IsArray()
  @ArrayNotEmpty()
  @IsHttpsUrl({ each: true })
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
      addUnseen(entries, page.games as unknown[], seenIds);
      offset += page.games.length;
    }
    return entries;
  };
}

const tapGenres = ['idle', 'clicker'];

const missingClidWarning =
  'PLAYGAMA_CLID is not set, so embed URLs carry no Playgama partner ID and plays are not credited to us';

function isSquareArt(image: string): boolean {
  return new URL(image).pathname.includes('/icon/');
}

function orientationOf(screen: PlaygamaEntry['screenOrientation']): GameOrientation | null {
  if (screen?.horizontal && screen.vertical) {
    return 'both';
  }
  if (screen?.horizontal) {
    return 'landscape';
  }
  return screen?.vertical ? 'portrait' : null;
}

function feedOwnedFields(entry: PlaygamaEntry, clid: string | undefined): FeedOwnedFields {
  const mobileReady = entry.mobileReady ?? [];
  const facts = {
    feedName: PLAYGAMA,
    howToPlay: entry.howToPlayText ?? null,
    orientation: orientationOf(entry.screenOrientation),
    playsOnPhone: mobileReady.includes('For Android') || mobileReady.includes('For IOS'),
    tags: tagSlugs(entry.tags ?? []),
    hasTapGenre: tapGenres.some((genre) => entry.genres?.includes(genre)),
  };
  return {
    title: entry.title,
    description: entry.description ?? null,
    howToPlay: facts.howToPlay,
    orientation: facts.orientation,
    playsOnPhone: facts.playsOnPhone,
    playsOnPc: mobileReady.includes('For Desktop'),
    hasInGamePurchases: entry.inGamePurchases === 'Yes',
    embedUrl: clid ? withSearchParam(entry.gameURL, 'clid', clid) : entry.gameURL,
    thumbnailUrl: entry.images.find((image) => !isSquareArt(image)) ?? entry.images[0],
    squareThumbnailUrl: entry.images.find(isSquareArt) ?? null,
    sameScreenTwoPlayer: isSameScreenTwoPlayer(entry),
    feedQuality: null,
    ...swipeFeedFields(facts),
  };
}

export function playgamaAdapter(
  download: CatalogSource,
  clid?: string,
): FeedAdapter<PlaygamaEntry> {
  return {
    download,
    warning: clid ? null : missingClidWarning,
    validEntry: validPlaygamaEntry,
    feedOwnedFields: (entry) => feedOwnedFields(entry, clid),
    filterReason,
    categorySlugs: (entry) => categorySlugs(entry.genres ?? []),
    tagSlugs: (entry) => tagSlugs(entry.tags ?? []),
    firstRunOrder: (entries) => entries,
  };
}
