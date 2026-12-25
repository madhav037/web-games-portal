import { isURL, ValidateBy, type ValidationOptions } from 'class-validator';
import { type Game, isSwipeFeedSuggestion, type SwipeFeedFacts, swipeFeedRank } from '@wgp/db';
import type { filterReasons } from './filters.js';

export type CatalogSource = () => Promise<readonly unknown[]>;

export interface FeedEntry {
  id: string;
  title: string;
}

export type FeedOwnedFields = Pick<
  Game,
  | 'title'
  | 'description'
  | 'howToPlay'
  | 'orientation'
  | 'playsOnPhone'
  | 'playsOnPc'
  | 'hasInGamePurchases'
  | 'embedUrl'
  | 'thumbnailUrl'
  | 'squareThumbnailUrl'
  | 'sameScreenTwoPlayer'
  | 'swipeFeedSuggested'
  | 'swipeFeedRank'
  | 'feedQuality'
>;

export function swipeFeedFields(
  facts: SwipeFeedFacts,
): Pick<FeedOwnedFields, 'swipeFeedSuggested' | 'swipeFeedRank'> {
  return { swipeFeedSuggested: isSwipeFeedSuggestion(facts), swipeFeedRank: swipeFeedRank(facts) };
}

export type FilterReason = (typeof filterReasons)[number];

export interface FeedAdapter<Entry extends FeedEntry = FeedEntry> {
  download: CatalogSource;
  warning: string | null;
  validEntry(raw: unknown): Entry | undefined;
  feedOwnedFields(entry: Entry, slug: string): FeedOwnedFields;
  filterReason(entry: Entry): FilterReason | null;
  categorySlugs(entry: Entry): string[];
  tagSlugs(entry: Entry): string[];
  firstRunOrder(entries: readonly Entry[]): readonly Entry[];
}

export function feedEntryId(raw: unknown): string | undefined {
  if (typeof raw !== 'object' || raw === null || !('id' in raw)) {
    return undefined;
  }
  return typeof raw.id === 'string' || typeof raw.id === 'number' ? String(raw.id) : undefined;
}

export function addUnseen(
  entries: unknown[],
  page: readonly unknown[],
  seenIds: Set<string>,
): void {
  for (const entry of page) {
    const id = feedEntryId(entry);
    if (id !== undefined && seenIds.has(id)) {
      continue;
    }
    if (id !== undefined) {
      seenIds.add(id);
    }
    entries.push(entry);
  }
}

export function withSearchParam(href: string, name: string, value: string): string {
  const url = new URL(href);
  url.searchParams.set(name, value);
  return url.href;
}

export function IsHttpsUrl(options?: ValidationOptions): PropertyDecorator {
  return ValidateBy(
    {
      name: 'isHttpsUrl',
      validator: {
        validate: (value: unknown) =>
          typeof value === 'string' &&
          isURL(value, { protocols: ['https'], require_protocol: true }) &&
          URL.canParse(value),
        defaultMessage: () => '$property must be an https URL',
      },
    },
    options,
  );
}
