import type { Metadata } from 'next';
import Link from 'next/link';
import { GameGrid } from '../../../components/ui/game-grid';
import { getGamesLikeOrNotFound } from '../../../lib/games';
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
  const { game, games } = await getGamesLikeOrNotFound((await params).slug);
  return (
    <main className="page-container py-4 md:py-6">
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
