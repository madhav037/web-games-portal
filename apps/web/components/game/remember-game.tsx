'use client';

import { useEffect } from 'react';
import {
  deviceStorage,
  flagRecentGames,
  type RecentGame,
  rememberGame,
} from '../../lib/recent-games';

export function RememberGame({
  game: { slug, title, thumbnailUrl, squareThumbnailUrl },
}: {
  game: RecentGame;
}) {
  useEffect(() => {
    rememberGame(deviceStorage(), { slug, title, thumbnailUrl, squareThumbnailUrl });
    flagRecentGames(true);
  }, [slug, title, thumbnailUrl, squareThumbnailUrl]);
  return null;
}
