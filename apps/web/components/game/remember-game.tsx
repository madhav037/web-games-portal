'use client';

import { useEffect } from 'react';
import {
  deviceStorage,
  flagRecentGames,
  type RecentGame,
  rememberGame,
} from '../../lib/recent-games';

export function RememberGame({ game: { slug, title, thumbnailUrl } }: { game: RecentGame }) {
  useEffect(() => {
    rememberGame(deviceStorage(), { slug, title, thumbnailUrl });
    flagRecentGames(true);
  }, [slug, title, thumbnailUrl]);
  return null;
}
