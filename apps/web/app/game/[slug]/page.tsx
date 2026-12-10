import type { Metadata } from 'next';
import { GameView, similarCount } from '../../../components/game/game-view';
import { thumbnailAt } from '../../../components/ui/game-tile';
import { getGameOrNotFound, listSimilarGamesOrNone } from '../../../lib/games';
import { pageMetadata } from '../../../lib/seo';
import { siteName } from '../../../lib/site';

// shortcut: rendered on every request so the build needs no running API (catalog reads are cached instead, ADR 0011), revisit page ISR or edge caching at the hosting decision (T9/T16)
export const dynamic = 'force-dynamic';

type Params = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const game = await getGameOrNotFound((await params).slug);
  return pageMetadata({
    path: `/game/${game.slug}`,
    title: `${game.title}: play free on ${siteName}`,
    description: game.description ?? `Play ${game.title} free in your browser on ${siteName}.`,
    image: thumbnailAt(game.thumbnailUrl, 1200),
  });
}

export default async function GamePage({ params }: Params) {
  const { slug } = await params;
  const [game, similar] = await Promise.all([
    getGameOrNotFound(slug),
    listSimilarGamesOrNone(slug, similarCount),
  ]);
  return <GameView game={game} similar={similar} />;
}
