'use client';

import { useEffect } from 'react';
import { clearRecentGames, recentGamesKey } from '../../lib/recent-games';
import { useRecentGames } from '../../lib/use-recent-games';
import { Button } from '../ui/button';
import { GameTile } from '../ui/game-tile';
import { Rail } from '../ui/rail';
import { SectionHeading } from '../ui/section-heading';
import { TileSkeleton } from '../ui/skeleton';

const shownCount = 8;
const tileClassName = 'w-23 shrink-0 md:w-33';
const flagScript = `try{if(JSON.parse(localStorage.getItem(${JSON.stringify(recentGamesKey)})||"[]").length)document.documentElement.dataset.recent=""}catch(e){}`;

export function KeepPlayingSlot({ className = '' }: { className?: string }) {
  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: flagScript }} />
      <div className={`hidden [html[data-recent]_&]:block ${className}`}>
        <KeepPlaying />
      </div>
    </>
  );
}

function KeepPlaying() {
  const games = useRecentGames();

  useEffect(() => {
    if (games?.length === 0) delete document.documentElement.dataset.recent;
    else if (games) document.documentElement.dataset.recent = '';
  }, [games]);

  if (games?.length === 0) return null;
  return (
    <section aria-labelledby="keep-playing" aria-busy={games === null || undefined}>
      <SectionHeading
        id="keep-playing"
        action={
          <Button variant="text" onClick={() => clearRecentGames(localStorage)}>
            Clear
          </Button>
        }
      >
        Keep playing
      </SectionHeading>
      <div className="mt-2">
        <Rail>
          {games === null
            ? Array.from({ length: 4 }, (_, index) => (
                <li key={index} className={tileClassName}>
                  <TileSkeleton />
                </li>
              ))
            : games.slice(0, shownCount).map((game) => (
                <li key={game.slug} className={tileClassName}>
                  <GameTile game={game} look="square" sizes="(min-width: 768px) 132px, 92px" />
                </li>
              ))}
        </Rail>
      </div>
    </section>
  );
}
