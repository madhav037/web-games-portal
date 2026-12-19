import type { GameDetail, SimilarGame } from '@wgp/api-contract';
import type { ReactNode } from 'react';
import { preconnect } from 'react-dom';
import { lookOf } from '../../lib/category-looks';
import { friendRoomsOn } from '../../lib/env';
import { firstSentence } from '../../lib/first-sentence';
import { gamesLikePath } from '../../lib/seo';
import { soundFontVariable } from '../../lib/sound-font';
import { gamePageGraph } from '../../lib/structured-data';
import { Button } from '../ui/button';
import { Icon } from '../ui/icon';
import { GameGrid } from '../ui/game-grid';
import { JsonLd } from '../ui/json-ld';
import { SectionHeading } from '../ui/section-heading';
import { ConsentBanner } from '../consent/consent-banner';
import { PlayWithFriendsButton } from '../rooms/play-with-friends-button';
import { BackToGame } from './back-to-game';
import { FavoriteButton } from './favorite-button';
import { FullscreenButton } from './fullscreen-button';
import { AboutGame, GameHeading, ReportControl } from './game-details';
import { GameSessionProvider } from './game-session';
import { GameStage } from './game-stage';
import { GameTopBar } from './game-top-bar';
import { PlayNext } from './play-next';
import { RememberGame } from './remember-game';
import { ReportProvider } from './report-problem';
import { ShareIconButton } from './share-button';

export const similarCount = 30;
const playNextCount = 6;
const pickCount = 3;

export function GameView({
  game,
  similar,
  banner,
  friendsAction,
  side,
}: {
  game: GameDetail;
  similar: SimilarGame[];
  banner?: ReactNode;
  friendsAction?: ReactNode;
  side?: ReactNode;
}) {
  preconnect(new URL(game.embedUrl).origin);
  const picks = similar.slice(0, pickCount);
  const moreLikeThis = similar.slice(playNextCount);
  const playNext = similar.slice(0, playNextCount);

  return (
    <GameSessionProvider
      landscape={game.orientation === 'landscape' || game.orientation === null}
      wholePageFullscreen={side !== undefined}
    >
      <ReportProvider
        slug={game.slug}
        doneIcon={<Icon name="check" size={20} className="shrink-0 text-safe" />}
      >
        <main className={`page-container pb-12 ${soundFontVariable}`}>
          <JsonLd items={gamePageGraph(game)} />
          {banner}
          <GameTopBar>
            <FavoriteButton
              slug={game.slug}
              icon={
                <Icon
                  name="heart"
                  size={20}
                  className="in-aria-pressed:fill-tomato in-aria-pressed:text-tomato"
                />
              }
            />
            <FullscreenButton
              icon={<Icon name="fullscreen" size={20} />}
              compactIcon={<Icon name="fullscreen" size={22} />}
            />
            <ShareIconButton
              title={game.title}
              slug={game.slug}
              icon={<Icon name="share" size={20} />}
              doneIcon={<Icon name="check" size={20} />}
            />
          </GameTopBar>
          <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(280px,340px)] lg:grid-rows-[auto_auto_1fr] lg:gap-x-7">
            <div className="lg:col-start-1">
              <GameStage
                key={game.slug}
                game={game}
                look={lookOf(game.categories[0]?.slug)}
                picks={picks}
                hint={firstSentence(game.howToPlay) ?? firstSentence(game.description)}
                sidewaysIcon={<Icon name="phone" size={22} className="shrink-0 rotate-90" />}
                exitFullscreenIcon={<Icon name="exitFullscreen" size={20} />}
              />
            </div>
            {side ? (
              <div className="lg:col-start-2 lg:row-span-3 lg:row-start-1">{side}</div>
            ) : null}
            <div className="lg:col-start-1">
              <GameHeading
                game={game}
                friendsAction={
                  friendsAction ??
                  (friendRoomsOn() ? (
                    <PlayWithFriendsButton
                      slug={game.slug}
                      icon={<Icon name="friends" size={20} />}
                    />
                  ) : null)
                }
              />
              <ConsentBanner placement="inPage" />
              <ReportControl picks={picks} />
            </div>
            {side ? (
              <div className="lg:col-start-1">
                <PlayNext games={playNext} wide />
              </div>
            ) : (
              <div className="lg:col-start-2 lg:row-span-3 lg:row-start-1">
                <PlayNext games={playNext} />
              </div>
            )}
          </div>
          {moreLikeThis.length > 0 ? (
            <section aria-labelledby="more-like-this" className="mt-10 md:mt-12">
              <SectionHeading
                id="more-like-this"
                action={
                  game.hasGamesLikePage ? (
                    <Button variant="text" href={gamesLikePath(game.slug)}>
                      See all games like {game.title}
                    </Button>
                  ) : null
                }
              >
                More games like this
              </SectionHeading>
              <div className="mt-4">
                <GameGrid games={moreLikeThis} aboveTheFold={false} />
              </div>
            </section>
          ) : null}
          <AboutGame game={game} />
          <BackToGame icon={<Icon name="back" size={20} className="rotate-90" />} />
          <RememberGame game={game} />
        </main>
      </ReportProvider>
    </GameSessionProvider>
  );
}
