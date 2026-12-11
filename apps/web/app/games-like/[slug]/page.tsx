import type { Metadata } from 'next';
import Link from 'next/link';
import { GameGrid } from '../../../components/ui/game-grid';
import { thumbnailAt } from '../../../components/ui/game-tile';
import { JsonLd } from '../../../components/ui/json-ld';
import { getGamesLikeOrNotFound } from '../../../lib/games';
import { answerSentence, browseMoreLinks, sharesLine } from '../../../lib/games-like';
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
  const gamesLike = await getGamesLikeOrNotFound((await params).slug);
  const { game, games } = gamesLike;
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
        <p className="mt-1.5 max-w-[80ch]">{answerSentence(gamesLike)}</p>
        <p className="mt-1.5 font-bold text-soft">
          <Link href={`/game/${game.slug}`} className="underline">
            Back to {game.title}
          </Link>
        </p>
      </header>
      <GameGrid games={games} label="Close matches" noteOf={sharesLine} />
      <nav aria-labelledby="browse-more" className="mt-10 md:mt-12">
        <h2 id="browse-more" className="text-display-lg">
          Browse more
        </h2>
        <ul className="mt-2.5 flex flex-wrap gap-x-4 gap-y-2 font-bold">
          {browseMoreLinks(game).map(({ href, name }) => (
            <li key={href}>
              <Link href={href} className="underline">
                {name}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </main>
  );
}
