import { type HiddenReason, normalisedPadded } from '@wgp/db';
import type { FilterReason } from './feed-adapter.js';
import type { GamedistributionEntry } from './gamedistribution-source.js';
import type { GamepixEntry } from './gamepix-source.js';
import type { PlaygamaEntry } from './playgama-source.js';

const brandWords = [
  'sprunki',
  'skibidi',
  'minecraft',
  'roblox',
  'among us',
  'mario',
  'sonic',
  'pokémon',
  'fortnite',
  'fnaf',
  'five nights',
  'poppy playtime',
  'huggy',
  'squid game',
  'plants vs zombies',
  'geometry dash',
  'gta',
  'grand theft',
  'vice city',
  'labubu',
  'tetris',
  'pac-man',
  'subway surfers',
  'angry birds',
  'flappy bird',
  'minion',
  'spongebob',
  'barbie',
  'hello kitty',
  'peppa',
  'stumble guys',
  'fall guys',
  'brainrot',
  'brainrots',
  'tung tung',
  'tralalero tralala',
  'bombardiro crocodilo',
  'ballerina cappuccina',
  'cappuccina',
  'chimpanzini bananini',
  'lirili larila',
  'brr brr patapim',
  'trippi troppi',
  'six seven',
];

const notFamilySafeWords = [
  'horror',
  'scary',
  'gore',
  'blood',
  'casino',
  'gambling',
  'slots',
  'kiss',
  'dating',
  'drunk',
  'beer',
];

const deniedTags = new Set([
  'roblox-games',
  'crazy-games',
  'unblocked',
  'kizi-games',
  'nickelodeon-games',
  'slither-io',
  'slitherio-games',
  '67-obby',
  'desktop-games',
  'android-games',
  'iphone-games',
  'webgl-games',
  'unity-games-online',
  'godot-games-online',
  'construct-games-online',
  'cocos-games-online',
  'defold-games-online',
  'gamemaker-games-online',
  'gdevelop-games-online',
  'scratch-games',
  'gam-supported-games',
  'games-for-pc',
  'touchscreen-games',
  'controller-compatible-games',
  'controller-games',
  'fullscreen-games',
  '2d-games',
  '1-player-games',
  'ai-games',
  'borwser-games',
]);

const boysGirlsWords = ['boy', 'boys', 'girl', 'girls'];

interface HandLists {
  hiddenAsBrandIds: ReadonlySet<string>;
  allowlistIds: ReadonlySet<string>;
}

export const handLists = {
  Playgama: {
    hiddenAsBrandIds: new Set(['112101', '109413']),
    allowlistIds: new Set(['108567']),
  },
  GamePix: {
    hiddenAsBrandIds: new Set<string>(),
    allowlistIds: new Set<string>(),
  },
  GameDistribution: {
    hiddenAsBrandIds: new Set<string>(),
    allowlistIds: new Set<string>(),
  },
} satisfies Record<string, HandLists>;

export const gamepixQualityFloor = 0.5;

const sameScreenTwoPlayerIds = new Set(['86262', '98051']);

export function isSameScreenTwoPlayer(entry: PlaygamaEntry): boolean {
  return sameScreenTwoPlayerIds.has(entry.id);
}

export const filterReasons = [
  'brand',
  'notFamilySafe',
  'unsupportedHost',
  'lowQuality',
  'duplicate',
] as const satisfies readonly HiddenReason[];

const brandPhrases = brandWords.map(normalisedPadded);
const notFamilySafePhrases = notFamilySafeWords.map(normalisedPadded);
const deniedTagPhrases = [...brandPhrases, ...boysGirlsWords.map(normalisedPadded)];

function mentions(texts: readonly string[], phrases: readonly string[]): boolean {
  const haystack = texts.map(normalisedPadded).join('');
  return phrases.some((phrase) => haystack.includes(phrase));
}

function onDomain(url: string, domain: string): boolean {
  const { hostname } = new URL(url);
  return hostname === domain || hostname.endsWith(`.${domain}`);
}

export function filterReason(
  entry: PlaygamaEntry,
  lists: HandLists = handLists.Playgama,
): FilterReason | null {
  if (lists.allowlistIds.has(entry.id)) {
    return null;
  }
  if (lists.hiddenAsBrandIds.has(entry.id) || mentions([entry.title, entry.slug], brandPhrases)) {
    return 'brand';
  }
  const labels = [entry.title, entry.slug, ...(entry.genres ?? []), ...(entry.tags ?? [])];
  if (mentions(labels, notFamilySafePhrases)) {
    return 'notFamilySafe';
  }
  return onDomain(entry.gameURL, 'playgama.com') ? null : 'unsupportedHost';
}

export function gamepixFilterReason(
  entry: GamepixEntry,
  lists: HandLists = handLists.GamePix,
  qualityFloor = gamepixQualityFloor,
): FilterReason | null {
  if (lists.allowlistIds.has(entry.id)) {
    return null;
  }
  if (
    lists.hiddenAsBrandIds.has(entry.id) ||
    mentions([entry.title, entry.namespace], brandPhrases)
  ) {
    return 'brand';
  }
  if (mentions([entry.title, entry.namespace, entry.category ?? ''], notFamilySafePhrases)) {
    return 'notFamilySafe';
  }
  if (!onDomain(entry.url, 'gamepix.com')) {
    return 'unsupportedHost';
  }
  return (entry.quality_score ?? qualityFloor) < qualityFloor ? 'lowQuality' : null;
}

const gamedistributionRatingLabels = ['No Blood', 'Kids Friendly', 'No Cruelty'];

export function gamedistributionTags(entry: GamedistributionEntry): string[] {
  return (entry.tags ?? []).filter((tag) => !gamedistributionRatingLabels.includes(tag));
}

export function artOfSize(entry: GamedistributionEntry, size: string): string | undefined {
  const endings = [`-${size}.jpg`, `-${size}.jpeg`];
  return (entry.assets ?? []).find((asset) =>
    endings.some((ending) => new URL(asset).pathname.endsWith(ending)),
  );
}

export const wideArt = (entry: GamedistributionEntry) => artOfSize(entry, '1280x720');

const gamedistributionGoodStatuses = new Set([1, 2]);

export function gamedistributionFilterReason(
  entry: GamedistributionEntry,
  lists: HandLists = handLists.GameDistribution,
): FilterReason | null {
  if (lists.allowlistIds.has(entry.id)) {
    return null;
  }
  const tags = gamedistributionTags(entry);
  if (lists.hiddenAsBrandIds.has(entry.id) || mentions([entry.title, ...tags], brandPhrases)) {
    return 'brand';
  }
  if (
    mentions([entry.title, ...tags, ...(entry.categories ?? [])], notFamilySafePhrases) ||
    !entry.tags?.includes('No Blood')
  ) {
    return 'notFamilySafe';
  }
  if (!onDomain(entry.url, 'gamedistribution.com')) {
    return 'unsupportedHost';
  }
  return wideArt(entry) && gamedistributionGoodStatuses.has(entry.status ?? 0)
    ? null
    : 'lowQuality';
}

const kebabCase = /^[a-z0-9]+(-[a-z0-9]+)*$/;

const longestTagSlug = 100;

export function tagSlugs(tags: readonly string[]): string[] {
  const slugs = tags
    .filter((tag) => !deniedTags.has(tag) && !mentions([tag], deniedTagPhrases))
    .map((tag) => tag.replace(/-games$/, ''))
    .filter((slug) => slug.length <= longestTagSlug && kebabCase.test(slug));
  return [...new Set(slugs)];
}
