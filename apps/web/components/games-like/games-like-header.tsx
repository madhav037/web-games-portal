import type { GamesLike } from '@wgp/api-contract';
import Link from 'next/link';
import { answerSentence } from '../../lib/games-like';
import { gamePath } from '../../lib/game-path';
import { thumbnailAt } from '../ui/game-tile';

export function GamesLikeHeader({ gamesLike }: { gamesLike: GamesLike }) {
  const { game } = gamesLike;
  return (
    <header className="md:flex md:items-end md:justify-between md:gap-8">
      <Link
        href={gamePath(game.slug)}
        prefetch={false}
        className="mb-3.5 flex items-center gap-3 rounded-md md:order-2 md:mb-0 md:w-33 md:shrink-0 md:flex-col md:items-start"
      >
        <img
          src={thumbnailAt(game.thumbnailUrl, 320)}
          alt=""
          width={320}
          height={320}
          decoding="async"
          className="aspect-square w-14 shrink-0 rounded-md bg-skeleton object-cover shadow-lift md:w-full"
        />
        <span className="text-sm font-extrabold text-soft">
          Back to{' '}
          <span className="block font-display text-base font-bold text-ink">{game.title}</span>
        </span>
      </Link>
      <div>
        <h1 className="text-display-xl">Games like {game.title}</h1>
        <p className="mt-2.5 max-w-[64ch] font-bold">{answerSentence(gamesLike)}</p>
      </div>
    </header>
  );
}
