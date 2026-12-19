'use client';

import { useEffect } from 'react';
import { readSignedInLetter } from '../../lib/account';
import { deviceStorage } from '../../lib/device-list';
import { recentGames, recentGamesFlag } from '../../lib/recent-games';
import { useDeviceList } from '../../lib/use-device-list';
import { useOnDemand } from '../../lib/use-on-demand';
import { KeepPlayingFrame } from './keep-playing-frame';

export function KeepPlayingSlot({ className = '' }: { className?: string }) {
  const games = useDeviceList(recentGames);
  const { Loaded: KeepPlaying, open } = useOnDemand(
    () => import('./keep-playing-row').then(({ KeepPlaying: Row }) => Row),
    'Keep playing row',
  );
  const played = Boolean(games?.length);

  useEffect(() => {
    if (played || readSignedInLetter(deviceStorage()) !== null) open();
    else if (games) recentGamesFlag.set(false);
  }, [games]);

  return (
    <div className={`hidden [html[data-recent]_&]:block ${className}`}>
      {KeepPlaying ? <KeepPlaying /> : games?.length === 0 ? null : <KeepPlayingFrame />}
    </div>
  );
}
