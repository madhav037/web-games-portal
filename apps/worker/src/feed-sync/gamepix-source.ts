import 'reflect-metadata';
import { isSwipeFeedSuggestion } from '@wgp/db';
import { plainToInstance, Transform } from 'class-transformer';
import {
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUrl,
  ValidateIf,
  validateSync,
} from 'class-validator';
import {
  addUnseen,
  type CatalogSource,
  type FeedAdapter,
  type FeedOwnedFields,
  withSearchParam,
} from './feed-adapter.js';
import { gamepixFilterReason } from './filters.js';
import { gamepixCategorySlugs } from './gamepix-categories.js';

export const GAMEPIX = 'GamePix';

export const GAMEPIX_FEED_URL = 'https://feeds.gamepix.com/v2/json';

const httpsUrl = { protocols: ['https'], require_protocol: true };

const pageSize = 96;

export class GamepixEntry {
  @Transform(({ value }: { value: unknown }) => (typeof value === 'number' ? String(value) : value))
  @IsString()
  @IsNotEmpty()
  id!: string;

  @IsString()
  @IsNotEmpty()
  namespace!: string;

  @IsString()
  @IsNotEmpty()
  title!: string;

  @IsUrl(httpsUrl)
  url!: string;

  @ValidateIf((entry: GamepixEntry) => entry.image != null || entry.banner_image == null)
  @IsUrl(httpsUrl)
  image?: string;

  @IsOptional()
  @IsUrl(httpsUrl)
  banner_image?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsString()
  category?: string;

  @IsOptional()
  @IsString()
  orientation?: string;

  @IsOptional()
  @IsNumber()
  quality_score?: number;

  @IsOptional()
  @IsString()
  date_published?: string;

  @IsOptional()
  @IsString()
  date_modified?: string;
}

function validGamepixEntry(raw: unknown): GamepixEntry | undefined {
  if (typeof raw !== 'object' || raw === null) {
    return undefined;
  }
  const entry = plainToInstance(GamepixEntry, raw);
  return validateSync(entry).length === 0 ? entry : undefined;
}

interface FeedPage {
  items: unknown[];
  next_url?: string | null;
}

function isFeedPage(page: unknown): page is FeedPage {
  return (
    typeof page === 'object' &&
    page !== null &&
    'items' in page &&
    Array.isArray(page.items) &&
    (!('next_url' in page) || page.next_url === null || typeof page.next_url === 'string')
  );
}

export function gamepixCatalogSource(feedUrl: string, sid: string): CatalogSource {
  return async () => {
    const firstPage = new URL(feedUrl);
    firstPage.searchParams.set('sid', sid);
    firstPage.searchParams.set('pagination', String(pageSize));
    firstPage.searchParams.set('page', '1');
    const entries: unknown[] = [];
    const seenIds = new Set<string>();
    const fetchedUrls = new Set<string>();
    let pageUrl: URL | undefined = firstPage;
    for (let pageNumber = 1; pageUrl; pageNumber++) {
      fetchedUrls.add(pageUrl.href);
      const response = await fetch(pageUrl, { signal: AbortSignal.timeout(60_000) });
      if (!response.ok) {
        throw new Error(`GamePix feed answered HTTP ${response.status} on page ${pageNumber}`);
      }
      const page: unknown = await response.json();
      if (!isFeedPage(page)) {
        throw new Error(`GamePix feed sent an unexpected page ${pageNumber}`);
      }
      const nextUrl: URL | undefined = page.next_url ? new URL(page.next_url, pageUrl) : undefined;
      if (nextUrl && page.items.length === 0) {
        throw new Error(`GamePix feed sent an empty page ${pageNumber} before its last page`);
      }
      if (nextUrl && nextUrl.origin !== firstPage.origin) {
        throw new Error(`GamePix feed sent a next_url off its origin on page ${pageNumber}`);
      }
      if (nextUrl && fetchedUrls.has(nextUrl.href)) {
        throw new Error(`GamePix feed sent a next_url it already sent on page ${pageNumber}`);
      }
      addUnseen(entries, page.items, seenIds);
      pageUrl = nextUrl;
    }
    return entries;
  };
}

function orientationOf(orientation: string | undefined): FeedOwnedFields['orientation'] {
  return orientation === 'landscape' || orientation === 'portrait' ? orientation : null;
}

function feedOwnedFields(entry: GamepixEntry, sid: string): FeedOwnedFields {
  const facts = {
    feedName: GAMEPIX,
    howToPlay: null,
    orientation: orientationOf(entry.orientation),
    playsOnPhone: true,
    tags: [],
  };
  return {
    title: entry.title,
    description: entry.description ?? null,
    howToPlay: facts.howToPlay,
    orientation: facts.orientation,
    playsOnPhone: facts.playsOnPhone,
    playsOnPc: true,
    hasInGamePurchases: false,
    embedUrl: withSearchParam(entry.url, 'sid', sid),
    thumbnailUrl: entry.banner_image ?? entry.image ?? '',
    squareThumbnailUrl: entry.banner_image ? (entry.image ?? null) : null,
    sameScreenTwoPlayer: false,
    swipeFeedSuggested: isSwipeFeedSuggestion(facts),
  };
}

const qualityOf = (entry: GamepixEntry) => entry.quality_score ?? Number.MIN_SAFE_INTEGER;

const bestQualityFirst = (a: GamepixEntry, b: GamepixEntry) => qualityOf(b) - qualityOf(a);

export function gamepixAdapter(download: CatalogSource, sid: string): FeedAdapter<GamepixEntry> {
  return {
    download,
    warning: null,
    validEntry: validGamepixEntry,
    feedOwnedFields: (entry) => feedOwnedFields(entry, sid),
    filterReason: gamepixFilterReason,
    categorySlugs: (entry) => gamepixCategorySlugs(entry.category),
    tagSlugs: () => [],
    firstRunOrder: (entries) => entries.toSorted(bestQualityFirst),
  };
}
