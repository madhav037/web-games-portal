'use client';

import { useEffect } from 'react';
import { readSignedInLetter } from '../../lib/account';
import { deviceStorage } from '../../lib/device-list';
import { refreshLibrary } from '../../lib/library-mirror';
import { recentGames, recentGamesFlag } from '../../lib/recent-games';
import { useDeviceList } from '../../lib/use-device-list';
import { RailTile } from '../ui/rail-tile';
import { KeepPlayingFrame } from './keep-playing-frame';

const shownCount = 8;

export function KeepPlaying() {
  const games = useDeviceList(recentGames);

  useEffect(() => {
    if (readSignedInLetter(deviceStorage()) === null) return;
    const controller = new AbortController();
    refreshLibrary(controller.signal).catch(() => undefined);
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (games) recentGamesFlag.set(games.length > 0);
  }, [games]);

  if (games?.length === 0) return null;
  return (
    <KeepPlayingFrame>
      {games?.slice(0, shownCount).map((game) => (
        <RailTile key={game.slug} game={game} />
      ))}
    </KeepPlayingFrame>
  );
}
