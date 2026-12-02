import type { Game } from '@wgp/api-contract';

export type RecentGame = Pick<Game, 'slug' | 'title' | 'thumbnailUrl'>;

export const recentGamesKey = 'recent-games';
const maxRecentGames = 24;
const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const listeners = new Set<() => void>();

function isRecentGame(value: unknown): value is RecentGame {
  if (typeof value !== 'object' || value === null) return false;
  const { slug, title, thumbnailUrl } = value as Record<string, unknown>;
  return (
    typeof slug === 'string' &&
    slugPattern.test(slug) &&
    typeof title === 'string' &&
    typeof thumbnailUrl === 'string'
  );
}

function parse(stored: string | null): RecentGame[] {
  try {
    const value: unknown = JSON.parse(stored ?? '[]');
    return Array.isArray(value) ? value.filter(isRecentGame) : [];
  } catch {
    return [];
  }
}

export function readRecentGames(storage: Storage): RecentGame[] {
  return parse(storage.getItem(recentGamesKey));
}

function write(storage: Storage, games: RecentGame[]): void {
  try {
    if (games.length === 0) storage.removeItem(recentGamesKey);
    else storage.setItem(recentGamesKey, JSON.stringify(games));
  } catch (error) {
    console.warn('This browser would not keep recent games', error);
  }
  listeners.forEach((listener) => listener());
}

export function rememberGame(storage: Storage, { slug, title, thumbnailUrl }: RecentGame): void {
  const rest = readRecentGames(storage).filter((game) => game.slug !== slug);
  write(storage, [{ slug, title, thumbnailUrl }, ...rest].slice(0, maxRecentGames));
}

export function clearRecentGames(storage: Storage): void {
  write(storage, []);
}

export function subscribeToRecentGames(listener: () => void): () => void {
  const onStorage = (event: StorageEvent) => {
    if (event.key === recentGamesKey || event.key === null) listener();
  };
  listeners.add(listener);
  window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', onStorage);
  };
}
