'use client';

import { useSyncExternalStore } from 'react';
import {
  type RecentGame,
  readRecentGames,
  recentGamesKey,
  subscribeToRecentGames,
} from './recent-games';

let cachedRaw: string | null | undefined;
let cachedGames: RecentGame[] = [];

function snapshot(): RecentGame[] {
  const raw = localStorage.getItem(recentGamesKey);
  if (raw !== cachedRaw) {
    cachedRaw = raw;
    cachedGames = readRecentGames(localStorage);
  }
  return cachedGames;
}

export function useRecentGames(): RecentGame[] | null {
  return useSyncExternalStore(subscribeToRecentGames, snapshot, () => null);
}
