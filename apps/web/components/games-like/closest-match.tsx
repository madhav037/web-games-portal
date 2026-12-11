import type { GamesLikeItem } from '@wgp/api-contract';
import Link from 'next/link';
import { gamePath } from '../../lib/game-path';
import { buttonClassName } from '../ui/button';
import { thumbnailAt, thumbnailSrcSet } from '../ui/game-tile';
import { Icon } from '../ui/icon';
import { LinkPending } from '../ui/link-pending';
import { MatchFacts } from './match-facts';

// shortcut: pixel values assume the 1240 px --container-page and its gutters, update them when either changes
const featuredSizes = '(min-width: 1348px) 620px, (min-width: 768px) 50vw, calc(100vw - 32px)';

export function ClosestMatch({ item }: { item: GamesLikeItem }) {
  return (
    <Link
      href={gamePath(item.slug)}
      prefetch={false}
      className="relative mt-6 block rounded-md motion-lift motion-press motion-press-tile md:grid md:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] md:items-center md:gap-8 md:rounded-lg md:bg-panel md:p-4 md:shadow-lift"
    >
      <span className="relative block">
        <img
          src={thumbnailAt(item.thumbnailUrl, 640)}
          srcSet={thumbnailSrcSet(item.thumbnailUrl, [480, 640, 960, 1280])}
          sizes={featuredSizes}
          alt=""
          width={1280}
          height={800}
          fetchPriority="high"
          decoding="async"
          className="aspect-[16/10] w-full rounded-md bg-skeleton object-cover shadow-lift md:shadow-none"
        />
        <span
          aria-hidden="true"
          className={`absolute -right-1 -bottom-3.5 md:-right-5 md:-bottom-5 ${buttonClassName({ variant: 'disc' })}`}
        >
          <Icon name="play" size={24} className="fill-current" />
          Play
        </span>
      </span>
      <span className="mt-4 block min-w-0 text-sm font-extrabold text-soft md:mt-0 md:text-base">
        <span className="inline-block rounded-sm bg-bar px-2.5 py-0.5 text-xs text-white">
          Closest match
        </span>
        <span className="mt-2.5 mb-1 block pr-24 font-display text-display-md font-bold text-ink md:pr-0 md:text-display-xl">
          {item.title}
        </span>
        <MatchFacts item={item} />
      </span>
      <LinkPending />
    </Link>
  );
}
