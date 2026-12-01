import type { HiddenReason } from '@wgp/db';
import type { PlaygamaEntry } from './playgama-source.js';

export const brandWords = [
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

export const notFamilySafeWords = [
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

export const hiddenAsBrandIds = new Set(['112101', '109413']);

export const allowlistIds = new Set(['108567']);

function words(text: string): string {
  const plain = text
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
  return ` ${plain} `;
}

const brandPhrases = brandWords.map(words);
const notFamilySafePhrases = notFamilySafeWords.map(words);

function mentions(texts: readonly string[], phrases: readonly string[]): boolean {
  const haystack = texts.map(words).join('');
  return phrases.some((phrase) => haystack.includes(phrase));
}

function onPlaygama(url: string): boolean {
  const { hostname } = new URL(url);
  return hostname === 'playgama.com' || hostname.endsWith('.playgama.com');
}

export function filterReason(entry: PlaygamaEntry): HiddenReason | null {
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
