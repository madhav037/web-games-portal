export const pathHeader = 'x-pathname';

export const gamePath = (slug: string) => `/game/${slug}`;

export type LostPath = { words: string; title: string | null };

const fillerWords = new Set(['game', 'games', 'play', 'online', 'free']);
const maxWords = 6;
const maxWordLength = 20;

const gamePagePath = /^\/(game|c|r)\//;

export function isGamePath(path: string | null): boolean {
  return path !== null && gamePagePath.test(path);
}

export function slugOf(path: string | null): string {
  return path?.split('/')[2] ?? '';
}

function titleCase(word: string): string {
  return /\d/.test(word) ? word.toUpperCase() : word[0]?.toUpperCase() + word.slice(1);
}

export function lostGameOf(path: string | null): LostPath {
  const words = slugOf(path)
    .toLowerCase()
    .replace(/%[0-9a-f]{2}/g, ' ')
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
    .slice(0, maxWords)
    .map((word) => word.slice(0, maxWordLength));
  return {
    words: words.filter((word) => !fillerWords.has(word)).join(' '),
    title: words.length > 0 ? words.map(titleCase).join(' ') : null,
  };
}
