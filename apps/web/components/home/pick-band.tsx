import type { Game } from '@wgp/api-contract';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { Button } from '../ui/button';
import { thumbnailAt, thumbnailSrcSet } from '../../lib/thumbnails';
import { Icon } from '../ui/icon';

export function PickBand({
  game,
  label,
  children,
}: {
  game: Pick<Game, 'slug' | 'title' | 'thumbnailUrl'> | undefined;
  label: string;
  children: ReactNode;
}) {
  return (
    <section aria-label={label} className="relative isolate pt-6.5 md:pt-11.5">
      <span
        aria-hidden="true"
        className="absolute inset-0 -z-1 bg-tomato [clip-path:polygon(0_14px,100%_0,100%_100%,0_100%)] md:[clip-path:polygon(0_26px,100%_0,100%_100%,0_100%)]"
      />
      <div className="page-container flex flex-wrap-reverse items-end gap-x-12 gap-y-4 text-on-brand md:gap-y-7">
        {game ? <PickArt game={game} /> : null}
        <div className={`min-w-0 flex-[1_1_300px] md:pb-17.5 ${game ? '' : 'pb-10'}`}>
          {children}
        </div>
      </div>
    </section>
  );
}

function PickArt({ game }: { game: Pick<Game, 'slug' | 'title' | 'thumbnailUrl'> }) {
  const href = `/game/${game.slug}`;
  return (
    <div className="relative -mb-11 min-w-0 flex-[999_1_520px] -rotate-[1.5deg] md:-mb-15">
      <Link
        href={href}
        tabIndex={-1}
        aria-hidden="true"
        className="block overflow-hidden rounded-lg border-heavy border-on-brand bg-stage shadow-lift"
      >
        <picture>
          <source media="(max-width: 767px)" srcSet={thumbnailAt(game.thumbnailUrl, 480)} />
          <img
            src={game.thumbnailUrl}
            srcSet={thumbnailSrcSet(game.thumbnailUrl, [960, 1280])}
            sizes="(min-width: 1024px) 760px, 100vw"
            alt=""
            width={1280}
            height={720}
            fetchPriority="high"
            decoding="async"
            className="aspect-[16/10] w-full object-cover motion-safe:animate-drift md:aspect-video"
          />
        </picture>
      </Link>
      <div className="absolute -right-1 -bottom-3.5 rotate-4 md:-right-3.5 md:-bottom-5.5 md:rotate-5">
        <Button variant="disc" href={href} aria-label={`Play ${game.title}`}>
          <Icon name="play" size={24} className="fill-current" />
          Play
        </Button>
      </div>
    </div>
  );
}
