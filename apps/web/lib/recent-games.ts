import type { TileGame } from '../components/ui/game-tile';
import { deviceList, htmlFlag } from './device-list';

export type RecentGame = TileGame;

export const recentGamesKey = 'recent-games';
const maxRecentGames = 24;
export const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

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

export const recentGames = deviceList({ key: recentGamesKey, isItem: isRecentGame });
export const recentGamesFlag = htmlFlag('recent', recentGamesKey);
export const readRecentGames = recentGames.read;
export const clearRecentGames = recentGames.clear;

export function rememberGame(
  storage: Storage | undefined,
  { slug, title, thumbnailUrl, squareThumbnailUrl }: RecentGame,
): void {
  const rest = readRecentGames(storage).filter((game) => game.slug !== slug);
  recentGames.write(
    storage,
    [{ slug, title, thumbnailUrl, squareThumbnailUrl }, ...rest].slice(0, maxRecentGames),
  );
}
