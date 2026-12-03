import type { TileGame } from '../components/ui/game-tile';

export type RecentGame = TileGame;

export const recentGamesKey = 'recent-games';
const maxRecentGames = 24;
const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const listeners = new Set<() => void>();

function isRecentGame(value: unknown): value is RecentGame {
  if (typeof value !== 'object' || value === null) return false;
  const { slug, title, thumbnailUrl, squareThumbnailUrl } = value as Record<string, unknown>;
  return (
    typeof slug === 'string' &&
    slugPattern.test(slug) &&
    typeof title === 'string' &&
    typeof thumbnailUrl === 'string' &&
    (squareThumbnailUrl == null || typeof squareThumbnailUrl === 'string')
  );
}

export function deviceStorage(): Storage | undefined {
  try {
    return window.localStorage;
  } catch {
    return undefined;
  }
}

export function storedRecentGames(storage: Storage | undefined): string | null {
  try {
    return storage?.getItem(recentGamesKey) ?? null;
  } catch {
    return null;
  }
}

export function parseRecentGames(stored: string | null): RecentGame[] {
  try {
    const value: unknown = JSON.parse(stored ?? '[]');
    return Array.isArray(value) ? value.filter(isRecentGame) : [];
  } catch {
    return [];
  }
}

export function readRecentGames(storage: Storage | undefined): RecentGame[] {
  return parseRecentGames(storedRecentGames(storage));
}

function write(storage: Storage | undefined, games: RecentGame[]): void {
  try {
    if (games.length === 0) storage?.removeItem(recentGamesKey);
    else storage?.setItem(recentGamesKey, JSON.stringify(games));
  } catch (error) {
    console.warn('This browser would not keep recent games', error);
  }
  listeners.forEach((listener) => listener());
}

export function rememberGame(
  storage: Storage | undefined,
  { slug, title, thumbnailUrl, squareThumbnailUrl }: RecentGame,
): void {
  const rest = readRecentGames(storage).filter((game) => game.slug !== slug);
  write(
    storage,
    [{ slug, title, thumbnailUrl, squareThumbnailUrl }, ...rest].slice(0, maxRecentGames),
  );
}

export function clearRecentGames(storage: Storage | undefined): void {
  write(storage, []);
}

export function flagRecentGames(present: boolean): void {
  if (present) document.documentElement.dataset.recent = '';
  else delete document.documentElement.dataset.recent;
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
