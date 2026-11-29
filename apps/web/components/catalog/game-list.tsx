import type { Game } from '@wgp/api-contract';
import Link from 'next/link';

export function GameList({ games }: { games: Game[] }) {
  if (games.length === 0) return <p className="mt-4">No Games yet.</p>;
  return (
    <ul className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-3">
      {games.map((game) => (
        <li key={game.slug}>
          <Link
            href={`/game/${game.slug}`}
            className="block rounded focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
          >
            <img
              src={game.thumbnailUrl}
              alt={game.title}
              width={448}
              height={252}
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
