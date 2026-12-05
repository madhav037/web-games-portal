'use client';

import { useSyncExternalStore } from 'react';
import {
  deviceStorage,
  parseRecentGames,
  type RecentGame,
  storedRecentGames,
  subscribeToRecentGames,
} from './recent-games';

let cachedRaw: string | null | undefined;
let cachedGames: RecentGame[] = [];

function snapshot(): RecentGame[] {
  const raw = storedRecentGames(deviceStorage());
  if (raw !== cachedRaw) {
    cachedRaw = raw;
    cachedGames = parseRecentGames(raw);
  }
  return cachedGames;
}

export function useRecentGames(): RecentGame[] | null {
  return useSyncExternalStore(subscribeToRecentGames, snapshot, () => null);
}
