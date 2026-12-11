import type { Metadata } from 'next';
import Link from 'next/link';
import { GameGrid } from '../../../components/ui/game-grid';
import { getGamesLikeOrNotFound } from '../../../lib/games';
import { answerSentence, browseMoreLinks, sharesLine } from '../../../lib/games-like';
import { pageMetadata } from '../../../lib/seo';
import { siteName } from '../../../lib/site';

// shortcut: rendered on every request so the build needs no running API (catalog reads are cached instead, ADR 0011), revisit page ISR or edge caching at the hosting decision (T9/T16)
export const dynamic = 'force-dynamic';

type Params = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { game, games } = await getGamesLikeOrNotFound((await params).slug);
  return pageMetadata({
    path: `/games-like/${game.slug}`,
    title: `Games like ${game.title}: ${games.length} free games to play now`,
    description: `Free games like ${game.title} to play in your browser on ${siteName}.`,
    indexable: false,
  });
}

export default async function GamesLikePage({ params }: Params) {
  const gamesLike = await getGamesLikeOrNotFound((await params).slug);
  const { game, games } = gamesLike;
  return (
    <main className="page-container py-4 md:py-6">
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
