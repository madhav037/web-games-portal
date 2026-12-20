import type { ReactNode, Ref } from 'react';
import { tabs } from '../layout/tab-bar';
import { TabLink } from '../layout/tab-link';
import { swipePath } from '../../lib/swipe-path';
import { Icon } from '../ui/icon';
import { swipeFeedMarker } from './swipe-feed-marker';

const menu = [
  ...tabs.slice(0, 2),
  { href: swipePath, label: 'Swipe', icon: 'phone' as const },
  ...tabs.slice(2),
];

export const floatingSurface =
  'bg-panel text-ink shadow-float motion-safe:transition-[translate,opacity,visibility] motion-safe:duration-300 motion-safe:ease-sheet';

export const awayWhilePlaying = 'invisible translate-y-[170px] opacity-0';

function FeedMenu({ away }: { away: boolean }) {
  return (
    <nav
      aria-label="Main"
      className={`absolute inset-x-3 bottom-[calc(18px+env(safe-area-inset-bottom))] z-20 mx-auto max-w-sm rounded-lg p-1.5 ${floatingSurface} ${away ? awayWhilePlaying : ''}`}
    >
      <ul className="grid grid-cols-5 gap-1">
        {menu.map(({ href, label, icon }) => (
          <li key={href}>
            <TabLink href={href}>
              <Icon name={icon} size={22} />
              {label}
            </TabLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}

export function SwipeShell({
  ref,
  playing = false,
  side,
  children,
}: {
  ref?: Ref<HTMLElement>;
  playing?: boolean;
  side?: ReactNode;
  children: ReactNode;
}) {
  return (
    <main
      ref={ref}
      data-swipe-feed={swipeFeedMarker}
      className="h-svh overflow-hidden bg-stage text-white md:grid md:grid-cols-[1fr_minmax(0,28rem)_1fr] md:gap-10"
    >
      <h1 className="sr-only">Swipe through games</h1>
      <div className="relative flex h-full flex-col overflow-hidden md:col-start-2">
        {children}
        <FeedMenu away={playing} />
      </div>
      {side}
    </main>
  );
}
