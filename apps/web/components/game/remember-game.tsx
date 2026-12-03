'use client';

import { useEffect } from 'react';
import { type RecentGame, rememberGame } from '../../lib/recent-games';

export function RememberGame({
  game: { slug, title, thumbnailUrl, squareThumbnailUrl },
}: {
  game: RecentGame;
}) {
  useEffect(() => {
    rememberGame(localStorage, { slug, title, thumbnailUrl, squareThumbnailUrl });
  }, [slug, title, thumbnailUrl, squareThumbnailUrl]);
  return null;
}
