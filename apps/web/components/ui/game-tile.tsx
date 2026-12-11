import type { Category, Game } from '@wgp/api-contract';
import Link from 'next/link';
import type { CSSProperties, ReactNode } from 'react';
import { lookOf } from '../../lib/category-looks';
import { type GameArtFields, gameArt } from '../../lib/thumbnails';
import { LinkPending } from './link-pending';

export type TileGame = Pick<Game, 'slug' | 'title'> & GameArtFields;

export const tileArtClassName = 'aspect-square w-full rounded-md bg-skeleton';

type TileLook = 'grid' | 'next' | 'quick' | 'square' | 'mosaic';

const looks: Record<TileLook, { link: string; art: string; title: string; wide?: true }> = {
  grid: {
    link: 'block rounded-md',
    art: `${tileArtClassName} shadow-lift`,
    title: 'mt-2 line-clamp-2 font-display text-xs md:text-sm',
  },
  next: {
    link: 'block rounded-md lg:flex lg:items-center lg:gap-3.5 lg:rounded-lg lg:bg-panel lg:p-2 lg:shadow-lift',
    art: 'aspect-[16/10] w-full rounded-md bg-skeleton shadow-lift lg:w-[46%] lg:shrink-0 lg:shadow-none',
    title: 'mt-2 line-clamp-2 font-display text-sm lg:mt-0 lg:text-base',
    wide: true,
  },
  quick: {
    link: 'block overflow-hidden rounded-md bg-white text-on-brand',
    art: 'aspect-video w-full bg-skeleton',
    title: 'block truncate px-2 py-1 font-display text-xs md:px-2.5 md:py-1.5 md:text-sm',
    wide: true,
  },
  square: {
    link: 'block rounded-md',
    art: tileArtClassName,
    title: 'mt-1.5 line-clamp-2 font-display text-xs md:text-sm',
  },
  mosaic: {
    link: 'block size-full overflow-hidden rounded-md bg-skeleton shadow-lift',
    art: 'size-full',
    title:
      'absolute bottom-1.5 left-1.5 line-clamp-2 max-w-[calc(100%-12px)] px-2 pt-0.75 pb-0.5 text-xs tile-label md:bottom-2 md:left-2 md:text-sm in-data-big:text-base md:in-data-big:text-lg',
  },
};

export function GameTile({
  game,
  sizes,
  priority = false,
  look = 'grid',
  category,
  isNew = false,
  note,
}: {
  game: TileGame;
  sizes: string;
  priority?: boolean;
  look?: TileLook;
  category?: Category | null;
  isNew?: boolean;
  note?: ReactNode;
}) {
  const style = looks[look];
  const art = gameArt(game, { square: !style.wide });
  return (
    <Link
      href={`/game/${game.slug}`}
      prefetch={false}
      className={`relative motion-lift motion-press motion-press-tile ${style.link}`}
    >
      <img
        src={art.src}
        srcSet={art.srcSet}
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
        {note ? (
          <span className="mt-0.5 block text-xs font-extrabold text-soft tabular-nums">{note}</span>
        ) : null}
        {category ? (
          <span
            style={{ '--cat': lookOf(category.slug).colour } as CSSProperties}
            className="mt-1 inline-block rounded-sm text-xs font-extrabold text-soft lg:mt-1.5 lg:bg-(--cat) lg:px-2 lg:py-0.5 lg:text-on-brand"
          >
            {category.name}
          </span>
        ) : null}
      </span>
      {isNew ? (
        <span className="absolute top-1.5 right-1.5 rounded-sm bg-sun px-2 py-px text-xs font-extrabold text-on-brand md:top-2 md:right-2">
          New
        </span>
      ) : null}
      <LinkPending />
    </Link>
  );
}
