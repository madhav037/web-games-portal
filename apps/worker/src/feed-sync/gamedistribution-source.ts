import 'reflect-metadata';
import { type GameOrientation, isSwipeFeedSuggestion } from '@wgp/db';
import { Expose, plainToInstance } from 'class-transformer';
import {
  IsArray,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUrl,
  validateSync,
} from 'class-validator';
import { gamePagePath } from '../common/game-page-path.js';
import {
  addUnseen,
  type CatalogSource,
  type FeedAdapter,
  type FeedOwnedFields,
  withSearchParam,
} from './feed-adapter.js';
import { gamedistributionCategorySlugs } from './gamedistribution-categories.js';
import {
  artOfSize,
  gamedistributionFilterReason,
  gamedistributionTags,
  tagSlugs,
  wideArt,
} from './filters.js';

export const GAMEDISTRIBUTION = 'GameDistribution';

export const GAMEDISTRIBUTION_FEED_URL =
  'https://catalog.api.gamedistribution.com/api/v2.0/rss/All/';

const httpsUrl = { protocols: ['https'], require_protocol: true };

const pageSize = 100;

const maxPages = 1000;

const listParams = {
  collection: 'all',
  categories: 'All',
  tags: 'All',
  subType: 'all',
  type: 'all',
  mobile: 'all',
  rewarded: 'all',
  amount: String(pageSize),
};

export class GamedistributionEntry {
  @Expose()
  @IsString()
  @IsNotEmpty()
  id!: string;

  @Expose({ name: 'Title' })
  @IsString()
  @IsNotEmpty()
  title!: string;

  @Expose({ name: 'Description' })
  @IsOptional()
  @IsString()
  description?: string | null;

  @Expose({ name: 'Instructions' })
  @IsOptional()
  @IsString()
  instructions?: string | null;

  @Expose({ name: 'Mobile' })
  @IsOptional()
  @IsString()
  mobile?: string | null;

  @Expose({ name: 'Width' })
  @IsOptional()
  @IsNumber()
  width?: number | null;

  @Expose({ name: 'Height' })
  @IsOptional()
  @IsNumber()
  height?: number | null;

  @Expose({ name: 'Status' })
  @IsOptional()
  @IsNumber()
  status?: number | null;

  @Expose({ name: 'Url' })
  @IsUrl(httpsUrl)
  url!: string;

  @Expose({ name: 'Asset' })
  @IsOptional()
  @IsArray()
  @IsUrl(httpsUrl, { each: true })
  assets?: string[] | null;

  @Expose({ name: 'Category' })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  categories?: string[] | null;

  @Expose({ name: 'Tag' })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[] | null;
}

function validGamedistributionEntry(raw: unknown): GamedistributionEntry | undefined {
  if (typeof raw !== 'object' || raw === null) {
    return undefined;
  }
  const entry = plainToInstance(GamedistributionEntry, raw, { excludeExtraneousValues: true });
  return validateSync(entry).length === 0 ? entry : undefined;
}

function withMd5AsId(entry: unknown): unknown {
  return typeof entry === 'object' &&
    entry !== null &&
    'Md5' in entry &&
    typeof entry.Md5 === 'string' &&
    entry.Md5 !== ''
    ? { ...entry, id: entry.Md5 }
    : entry;
}

export function gamedistributionCatalogSource(feedUrl: string): CatalogSource {
  return async () => {
    const entries: unknown[] = [];
    const seenIds = new Set<string>();
    for (let pageNumber = 1; pageNumber <= maxPages; pageNumber++) {
      const pageUrl = new URL(feedUrl);
      for (const [name, value] of Object.entries(listParams)) {
        pageUrl.searchParams.set(name, value);
      }
      pageUrl.searchParams.set('page', String(pageNumber));
      pageUrl.searchParams.set('format', 'json');
      const response = await fetch(pageUrl, { signal: AbortSignal.timeout(60_000) });
      if (!response.ok) {
        throw new Error(
          `GameDistribution feed answered HTTP ${response.status} on page ${pageNumber}`,
        );
      }
      const page: unknown = await response.json();
      if (!Array.isArray(page)) {
        throw new Error(`GameDistribution feed sent an unexpected page ${pageNumber}`);
      }
      if (page.length === 0) {
        return entries;
      }
      addUnseen(entries, page.map(withMd5AsId), seenIds);
    }
    throw new Error(`GameDistribution feed did not end within ${maxPages} pages`);
  };
}

const defaultSize = { width: 800, height: 600 };

function orientationOf({ width, height }: GamedistributionEntry): GameOrientation | null {
  if (width == null || height == null) {
    return null;
  }
  if (height > width) {
    return 'portrait';
  }
  if (width === defaultSize.width && height === defaultSize.height) {
    return null;
  }
  return width > height ? 'landscape' : null;
}

function feedOwnedFields(
  entry: GamedistributionEntry,
  slug: string,
  siteUrl: string,
): FeedOwnedFields {
  const facts = {
    feedName: GAMEDISTRIBUTION,
    howToPlay: entry.instructions || null,
    orientation: orientationOf(entry),
    playsOnPhone: entry.mobile === 'true',
    tags: tagSlugs(gamedistributionTags(entry)),
  };
  const squareArt = artOfSize(entry, '512x512') ?? null;
  return {
    title: entry.title,
    description: entry.description ?? null,
    howToPlay: facts.howToPlay,
    orientation: facts.orientation,
    playsOnPhone: facts.playsOnPhone,
    playsOnPc: true,
    hasInGamePurchases: false,
    embedUrl: withSearchParam(
      entry.url,
      'gd_sdk_referrer_url',
      new URL(gamePagePath(slug), siteUrl).href,
    ),
    thumbnailUrl: wideArt(entry) ?? entry.assets?.[0] ?? '',
    squareThumbnailUrl: squareArt,
    sameScreenTwoPlayer: false,
    swipeFeedSuggested: isSwipeFeedSuggestion(facts),
  };
}

export function gamedistributionAdapter(
  download: CatalogSource,
  siteUrl: string,
): FeedAdapter<GamedistributionEntry> {
  return {
    download,
    warning: null,
    validEntry: validGamedistributionEntry,
    feedOwnedFields: (entry, slug) => feedOwnedFields(entry, slug, siteUrl),
    filterReason: gamedistributionFilterReason,
    categorySlugs: (entry) => gamedistributionCategorySlugs(entry.categories ?? []),
    tagSlugs: (entry) => tagSlugs(gamedistributionTags(entry)),
    firstRunOrder: (entries) => entries,
  };
}
