import type { Category, Game } from '@wgp/api-contract';
import Link from 'next/link';
import type { CSSProperties } from 'react';
import { lookOf } from '../../lib/category-looks';
import { LinkPending } from './link-pending';

export type TileGame = Pick<Game, 'slug' | 'title' | 'thumbnailUrl'>;

export const tileArtClassName = 'aspect-square w-full rounded-md bg-skeleton';

// shortcut: sizes thumbnails through Playgama's CDN width parameter, until the worker pre-sizes them into R2 (technical-design §8)
export function thumbnailSrcSet(thumbnailUrl: string): string | undefined {
  if (!URL.canParse(thumbnailUrl)) return undefined;
  return [320, 384, 448]
    .map((width) => {
      const url = new URL(thumbnailUrl);
      url.searchParams.set('width', String(width));
      return `${url.href} ${width}w`;
    })
    .join(', ');
}

type TileLook = 'grid' | 'next' | 'quick' | 'square';

const looks: Record<TileLook, { link: string; art: string; title: string }> = {
  grid: {
    link: 'block rounded-md',
    art: `${tileArtClassName} shadow-lift`,
    title: 'mt-2 line-clamp-2 font-display text-xs md:text-sm',
  },
  next: {
    link: 'block rounded-md lg:flex lg:items-center lg:gap-3.5 lg:rounded-lg lg:bg-panel lg:p-2 lg:shadow-lift',
    art: 'aspect-[16/10] w-full rounded-md bg-skeleton shadow-lift lg:w-[46%] lg:shrink-0 lg:shadow-none',
    title: 'mt-2 line-clamp-2 font-display text-sm lg:mt-0 lg:text-base',
  },
  quick: {
    link: 'block overflow-hidden rounded-md bg-white text-on-brand',
    art: 'aspect-video w-full bg-skeleton',
    title: 'block truncate px-2 py-1 font-display text-xs md:px-2.5 md:py-1.5 md:text-sm',
  },
  square: {
    link: 'block rounded-md',
    art: `${tileArtClassName}`,
    title: 'mt-1.5 line-clamp-2 font-display text-xs md:text-sm',
  },
};

export function GameTile({
  game,
  sizes,
  priority = false,
  look = 'grid',
  category,
}: {
  game: TileGame;
  sizes: string;
  priority?: boolean;
  look?: TileLook;
  category?: Category | null;
}) {
  const style = looks[look];
  return (
    <Link
      href={`/game/${game.slug}`}
      className={`relative motion-lift motion-press motion-press-tile ${style.link}`}
    >
      <img
        src={game.thumbnailUrl}
        srcSet={thumbnailSrcSet(game.thumbnailUrl)}
        sizes={sizes}
        alt=""
        width={448}
        height={448}
        fetchPriority={priority ? 'high' : 'low'}
        loading={priority ? undefined : 'lazy'}
        decoding="async"
        className={`object-cover ${style.art}`}
      />
      <span className="min-w-0">
        <span className={`block ${style.title}`}>{game.title}</span>
        {category ? (
          <span
            style={{ '--cat': lookOf(category.slug).colour } as CSSProperties}
            className="mt-1 inline-block rounded-sm text-xs font-extrabold text-soft lg:mt-1.5 lg:bg-(--cat) lg:px-2 lg:py-0.5 lg:text-on-brand"
          >
            {category.name}
          </span>
        ) : null}
      </span>
      <LinkPending />
    </Link>
  );
}
