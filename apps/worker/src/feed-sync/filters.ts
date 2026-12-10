import type { HiddenReason } from '@wgp/db';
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

const hiddenAsBrandIds = new Set(['112101', '109413']);

const allowlistIds = new Set(['108567']);

const sameScreenTwoPlayerIds = new Set(['86262', '98051']);

export function isSameScreenTwoPlayer(entry: PlaygamaEntry): boolean {
  return sameScreenTwoPlayerIds.has(entry.id);
}

export const filterReasons = [
  'brand',
  'notFamilySafe',
  'unsupportedHost',
] as const satisfies readonly HiddenReason[];

function normalisedPadded(text: string): string {
  const plain = text
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
  return ` ${plain} `;
}

const brandPhrases = brandWords.map(normalisedPadded);
const notFamilySafePhrases = notFamilySafeWords.map(normalisedPadded);
const deniedTagPhrases = [...brandPhrases, ...boysGirlsWords.map(normalisedPadded)];

function mentions(texts: readonly string[], phrases: readonly string[]): boolean {
  const haystack = texts.map(normalisedPadded).join('');
  return phrases.some((phrase) => haystack.includes(phrase));
}

function onPlaygama(url: string): boolean {
  const { hostname } = new URL(url);
  return hostname === 'playgama.com' || hostname.endsWith('.playgama.com');
}

export function filterReason(entry: PlaygamaEntry): (typeof filterReasons)[number] | null {
  if (allowlistIds.has(entry.id)) {
    return null;
  }
  if (hiddenAsBrandIds.has(entry.id) || mentions([entry.title, entry.slug], brandPhrases)) {
    return 'brand';
  }
  const labels = [entry.title, entry.slug, ...(entry.genres ?? []), ...(entry.tags ?? [])];
  if (mentions(labels, notFamilySafePhrases)) {
    return 'notFamilySafe';
  }
  return onPlaygama(entry.gameURL) ? null : 'unsupportedHost';
}

const kebabCase = /^[a-z0-9]+(-[a-z0-9]+)*$/;

export function tagSlugs(tags: readonly string[]): string[] {
  const slugs = tags
    .filter((tag) => !deniedTags.has(tag) && !mentions([tag], deniedTagPhrases))
    .map((tag) => tag.replace(/-games$/, ''))
    .filter((slug) => kebabCase.test(slug));
  return [...new Set(slugs)];
}
