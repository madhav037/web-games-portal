import Link from 'next/link';
import { swipePath } from '../../lib/swipe-path';
import { Icon } from '../ui/icon';

export function SwipeBand() {
  return (
    <Link
      href={swipePath}
      prefetch={false}
      className="mt-8 flex items-center gap-3 rounded-lg bg-bar px-4 py-3.5 text-white motion-lift motion-press motion-press-tile md:mt-10"
    >
      <Icon name="phone" />
      <span className="min-w-0 flex-1">
        <span className="block font-display text-display-sm font-bold">Swipe through games</span>
        <span className="block text-sm opacity-80">
          One at a time. Tap Play on the ones you like.
        </span>
      </span>
      <Icon name="chevron" size={22} className="-rotate-90" />
    </Link>
  );
}
