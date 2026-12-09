import { ApiError, type GameDetail } from '@wgp/api-contract';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { preconnect } from 'react-dom';
import { FullscreenButton } from '../../../components/game/fullscreen-button';
import { BackToGame } from '../../../components/game/back-to-game';
import { AboutGame, GameHeading } from '../../../components/game/game-details';
import { GameSessionProvider } from '../../../components/game/game-session';
import { GameStage } from '../../../components/game/game-stage';
import { GameTopBar } from '../../../components/game/game-top-bar';
import { PlayNext } from '../../../components/game/play-next';
import { RememberGame } from '../../../components/game/remember-game';
import { ShareIconButton } from '../../../components/game/share-button';
import { thumbnailAt } from '../../../components/ui/game-tile';
import { GameGrid } from '../../../components/ui/game-grid';
import { JsonLd } from '../../../components/ui/json-ld';
import { SectionHeading } from '../../../components/ui/section-heading';
import { lookOf } from '../../../lib/category-looks';
import { getGame, listSimilarGamesOrNone } from '../../../lib/games';
import { pageMetadata } from '../../../lib/seo';
import { siteName } from '../../../lib/site';
import { soundFontVariable } from '../../../lib/sound-font';
import { gamePageGraph } from '../../../lib/structured-data';

// shortcut: rendered on every request so the build needs no running API (catalog reads are cached instead, ADR 0010), revisit page ISR or edge caching at the hosting decision (T9/T16)
export const dynamic = 'force-dynamic';

const similarCount = 30;
const playNextCount = 6;
const pickCount = 3;

type Params = { params: Promise<{ slug: string }> };

async function loadGame(slug: string): Promise<GameDetail> {
  return getGame(slug).catch((error: unknown) => {
    if (error instanceof ApiError && error.code === 'GAME_NOT_FOUND') notFound();
    throw error;
  });
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const game = await loadGame((await params).slug);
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
    loadGame(slug),
    listSimilarGamesOrNone(slug, similarCount),
  ]);
  preconnect(new URL(game.embedUrl).origin);
  const picks = similar.slice(0, pickCount);
  const moreLikeThis = similar.slice(playNextCount);

  return (
    <GameSessionProvider landscape={game.orientation === 'landscape' || game.orientation === null}>
      <main className={`page-container pb-12 ${soundFontVariable}`}>
        <JsonLd items={gamePageGraph(game)} />
        <GameTopBar>
          <FullscreenButton />
          <ShareIconButton title={game.title} />
        </GameTopBar>
        <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(280px,340px)] lg:grid-rows-[auto_auto_1fr] lg:gap-x-7">
          <div className="lg:col-start-1">
            <GameStage
              key={game.slug}
              game={game}
              look={lookOf(game.categories[0]?.slug)}
              picks={picks}
            />
          </div>
          <div className="lg:col-start-1">
            <GameHeading game={game} />
          </div>
          <div className="lg:col-start-2 lg:row-span-3 lg:row-start-1">
            <PlayNext games={similar.slice(0, playNextCount)} />
          </div>
        </div>
        {moreLikeThis.length > 0 ? (
          <section aria-labelledby="more-like-this" className="mt-10 md:mt-12">
            <SectionHeading id="more-like-this">More games like this</SectionHeading>
            <div className="mt-4">
              <GameGrid games={moreLikeThis} aboveTheFold={false} />
            </div>
          </section>
        ) : null}
        <AboutGame game={game} />
        <BackToGame />
        <RememberGame game={game} />
      </main>
    </GameSessionProvider>
  );
}
