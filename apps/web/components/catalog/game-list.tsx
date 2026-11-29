import type { Game } from '@wgp/api-contract';
import Link from 'next/link';

// shortcut: sizes thumbnails through Playgama's CDN width parameter, until the worker pre-sizes them into R2 (technical-design §8)
function thumbnailSrcSet(thumbnailUrl: string): string | undefined {
  if (!URL.canParse(thumbnailUrl)) return undefined;
  return [320, 448]
    .map((width) => {
      const url = new URL(thumbnailUrl);
      url.searchParams.set('width', String(width));
      return `${url.href} ${width}w`;
    })
    .join(', ');
}

export function GameList({ games }: { games: Game[] }) {
  if (games.length === 0) return <p className="mt-4">No Games yet.</p>;
  return (
    <ul className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-3">
      {games.map((game, index) => (
        <li key={game.slug}>
          <Link
            href={`/game/${game.slug}`}
            className="block rounded focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
          >
            <img
              src={game.thumbnailUrl}
              srcSet={thumbnailSrcSet(game.thumbnailUrl)}
              sizes="(min-width: 768px) 230px, (min-width: 640px) calc(33.3vw - 27px), calc(50vw - 32px)"
              alt={game.title}
              width={448}
              height={252}
              fetchPriority={index === 0 ? 'high' : undefined}
              loading={index === 0 ? undefined : 'lazy'}
              decoding="async"
              className="h-auto w-full rounded"
            />
            <span aria-hidden="true" className="mt-1 block">
              {game.title}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
