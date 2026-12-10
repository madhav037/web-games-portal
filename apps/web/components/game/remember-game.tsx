'use client';

import { useEffect } from 'react';
import { deviceStorage } from '../../lib/device-list';
import { type RecentGame, recentGamesFlag, rememberGame } from '../../lib/recent-games';

export function RememberGame({
  game: { slug, title, thumbnailUrl, squareThumbnailUrl },
}: {
  game: RecentGame;
}) {
  useEffect(() => {
    rememberGame(deviceStorage(), { slug, title, thumbnailUrl, squareThumbnailUrl });
    recentGamesFlag.set(true);
  }, [slug, title, thumbnailUrl, squareThumbnailUrl]);
  return null;
}
