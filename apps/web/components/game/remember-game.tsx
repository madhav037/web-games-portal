'use client';

import { useEffect } from 'react';
import { type RecentGame, rememberGame } from '../../lib/recent-games';

export function RememberGame({ game: { slug, title, thumbnailUrl } }: { game: RecentGame }) {
  useEffect(() => {
    rememberGame(localStorage, { slug, title, thumbnailUrl });
  }, [slug, title, thumbnailUrl]);
  return null;
}
