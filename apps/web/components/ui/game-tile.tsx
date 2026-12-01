import type { Game } from '@wgp/api-contract';
import Link from 'next/link';

export const tileArtClassName = 'aspect-square w-full rounded-md bg-skeleton';

// shortcut: sizes thumbnails through Playgama's CDN width parameter, until the worker pre-sizes them into R2 (technical-design §8)
function thumbnailSrcSet(thumbnailUrl: string): string | undefined {
  if (!URL.canParse(thumbnailUrl)) return undefined;
  return [320, 384, 448]
    .map((width) => {
      const url = new URL(thumbnailUrl);
      url.searchParams.set('width', String(width));
      return `${url.href} ${width}w`;
    })
    .join(', ');
}

export function GameTile({
  game,
  sizes,
  priority = false,
}: {
  game: Game;
  sizes: string;
  priority?: boolean;
}) {
  return (
    <Link
      href={`/game/${game.slug}`}
      className="motion-lift motion-press motion-press-tile block rounded-md"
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
        className={`${tileArtClassName} object-cover shadow-lift`}
      />
      <span className="mt-2 line-clamp-2 font-display text-xs md:text-sm">{game.title}</span>
    </Link>
  );
}
