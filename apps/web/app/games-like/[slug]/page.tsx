import type { Metadata } from 'next';
import Link from 'next/link';
import { GameGrid } from '../../../components/ui/game-grid';
import { thumbnailAt } from '../../../components/ui/game-tile';
import { JsonLd } from '../../../components/ui/json-ld';
import { getGamesLikeOrNotFound } from '../../../lib/games';
import { gamePath, gamesLikeCopy, gamesLikePath, pageMetadata } from '../../../lib/seo';
import { listingPageGraph } from '../../../lib/structured-data';

// shortcut: rendered on every request so the build needs no running API (catalog reads are cached instead, ADR 0011), revisit page ISR or edge caching at the hosting decision (T9/T16)
export const dynamic = 'force-dynamic';

type Params = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const gamesLike = await getGamesLikeOrNotFound((await params).slug);
  return pageMetadata({
    ...gamesLikeCopy(gamesLike),
    path: gamesLikePath(gamesLike.game.slug),
    image: thumbnailAt(gamesLike.game.thumbnailUrl, 1200),
    indexable: gamesLike.indexable,
  });
}

export default async function GamesLikePage({ params }: Params) {
  const { game, games } = await getGamesLikeOrNotFound((await params).slug);
  return (
    <main className="page-container py-4 md:py-6">
      <JsonLd
        items={listingPageGraph(
          [
            { name: game.title, path: gamePath(game.slug) },
            { name: `Games like ${game.title}`, path: gamesLikePath(game.slug) },
          ],
          games,
        )}
      />
      <header className="mb-5 md:mb-6">
        <h1 className="text-display-xl">Games like {game.title}</h1>
        <p className="mt-1.5 font-bold text-soft">
          <Link href={`/game/${game.slug}`} className="underline">
            Back to {game.title}
          </Link>
        </p>
      </header>
      <GameGrid games={games} />
    </main>
  );
}
