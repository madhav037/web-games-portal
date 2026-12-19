import type { ReactNode } from 'react';
import { clearRecentGames } from '../../lib/recent-games';
import { deviceStorage } from '../../lib/device-list';
import { Button } from '../ui/button';
import { Rail, railTileClassName } from '../ui/rail';
import { SectionHeading } from '../ui/section-heading';
import { TileSkeleton } from '../ui/skeleton';

export function KeepPlayingFrame({ children }: { children?: ReactNode }) {
  return (
    <section aria-labelledby="keep-playing" aria-busy={children ? undefined : true}>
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
          {children ??
            Array.from({ length: 4 }, (_, index) => (
              <li key={index} className={railTileClassName}>
                <TileSkeleton />
              </li>
            ))}
        </Rail>
      </div>
    </section>
  );
}
