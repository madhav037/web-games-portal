import type { TileGame } from '../components/ui/game-tile';
import { deviceList, htmlFlag } from './device-list';

export type RecentGame = TileGame;

export const recentGamesKey = 'recent-games';
const maxRecentGames = 24;
export const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function isRecentGame(value: unknown): value is RecentGame {
  if (typeof value !== 'object' || value === null) return false;
  const { slug, title, thumbnailUrl, thumbnailSrcSet, squareThumbnailUrl, squareThumbnailSrcSet } =
    value as Record<string, unknown>;
  return (
    typeof slug === 'string' &&
    slugPattern.test(slug) &&
    typeof title === 'string' &&
    typeof thumbnailUrl === 'string' &&
    [thumbnailSrcSet, squareThumbnailUrl, squareThumbnailSrcSet].every(
      (field) => field == null || typeof field === 'string',
    )
  );
}

export const recentGames = deviceList({ key: recentGamesKey, isItem: isRecentGame });
export const recentGamesFlag = htmlFlag('recent', recentGamesKey);
export const readRecentGames = recentGames.read;
export const clearRecentGames = recentGames.clear;

export function recentGame({
  slug,
  title,
  thumbnailUrl,
  thumbnailSrcSet,
  squareThumbnailUrl,
  squareThumbnailSrcSet,
}: RecentGame): RecentGame {
  return { slug, title, thumbnailUrl, thumbnailSrcSet, squareThumbnailUrl, squareThumbnailSrcSet };
}

export function rememberGame(storage: Storage | undefined, game: RecentGame): void {
  const rest = readRecentGames(storage).filter(({ slug }) => slug !== game.slug);
  recentGames.write(storage, [recentGame(game), ...rest].slice(0, maxRecentGames));
}
