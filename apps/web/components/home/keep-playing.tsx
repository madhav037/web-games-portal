'use client';

import { useEffect } from 'react';
import { readSignedInLetter } from '../../lib/account';
import { deviceStorage } from '../../lib/device-list';
import { refreshLibrary } from '../../lib/library-mirror';
import { clearRecentGames, recentGames, recentGamesFlag } from '../../lib/recent-games';
import { useDeviceList } from '../../lib/use-device-list';
import { Button } from '../ui/button';
import { Rail, RailTile, railTileClassName } from '../ui/rail';
import { SectionHeading } from '../ui/section-heading';
import { TileSkeleton } from '../ui/skeleton';

const shownCount = 8;

export function RecentGamesFlag() {
  return <script dangerouslySetInnerHTML={{ __html: recentGamesFlag.script }} />;
}

export function KeepPlayingSlot({ className = '' }: { className?: string }) {
  return (
    <div className={`hidden [html[data-recent]_&]:block ${className}`}>
      <KeepPlaying />
    </div>
  );
}

function KeepPlaying() {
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
    <section aria-labelledby="keep-playing" aria-busy={games === null || undefined}>
      <SectionHeading
        id="keep-playing"
        action={
          <span className="[html[data-signed-in]_&]:hidden">
            <Button variant="text" onClick={() => clearRecentGames(deviceStorage())}>
              Clear
            </Button>
          </span>
        }
      >
        Keep playing
      </SectionHeading>
      <div className="mt-2">
        <Rail>
          {games === null
            ? Array.from({ length: 4 }, (_, index) => (
                <li key={index} className={railTileClassName}>
                  <TileSkeleton />
                </li>
              ))
            : games.slice(0, shownCount).map((game) => <RailTile key={game.slug} game={game} />)}
        </Rail>
      </div>
    </section>
  );
}
