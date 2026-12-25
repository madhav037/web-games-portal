import type { GameDetail, SimilarGame } from '@wgp/api-contract';
import type { ReactNode } from 'react';
import { preconnect } from 'react-dom';
import { adSpaceOn } from '../../lib/ads';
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
import { AdSlot } from '../ads/ad-slot';
import { LazyAdsStart } from '../ads/lazy-ads-start';
import { ConsentBanner } from '../consent/consent-banner';
import { PlayWithFriendsButton } from '../rooms/play-with-friends-button';
import { actionIcons } from './action-icons';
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
  stageCard,
  friendsAction,
  side,
  underStage,
  ads = false,
}: {
  game: GameDetail;
  similar: SimilarGame[];
  stageCard?: ReactNode;
  friendsAction?: ReactNode;
  side?: ReactNode;
  underStage?: ReactNode;
  ads?: boolean;
}) {
  preconnect(new URL(game.embedUrl).origin);
  const picks = similar.slice(0, pickCount);
  const moreLikeThis = similar.slice(playNextCount);
  const playNext = similar.slice(0, playNextCount);
  const besideAd = ads && adSpaceOn('game-side');

  const moreLikeThisSection =
    moreLikeThis.length > 0 ? (
      <section
        aria-labelledby="more-like-this"
        className={`mt-10 md:mt-12 ${besideAd ? 'lg:col-[1/span_2] [html[data-ads-allowed]_&]:lg:col-[1]' : ''}`}
      >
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
    ) : null;

  return (
    <GameSessionProvider
      landscape={game.orientation === 'landscape' || game.orientation === null}
      wholePageFullscreen={side !== undefined}
    >
      <ReportProvider slug={game.slug} doneIcon={actionIcons.done}>
        <link rel="expect" href="#game-stage" blocking="render" />
        <main className={`page-container pb-12 ${soundFontVariable}`}>
          <JsonLd items={gamePageGraph(game)} />
          <GameTopBar>
            <FavoriteButton slug={game.slug} icon={actionIcons.heart} />
            <FullscreenButton
              icon={<Icon name="fullscreen" size={20} />}
              compactIcon={<Icon name="fullscreen" size={22} />}
            />
            <ShareIconButton
              title={game.title}
              slug={game.slug}
              icon={actionIcons.share}
              doneIcon={actionIcons.shared}
            />
          </GameTopBar>
          <div
            className={`lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(280px,340px)] lg:grid-rows-[auto_auto_1fr] lg:gap-x-7 ${besideAd ? '[html[data-ads-allowed]_&]:lg:grid-cols-[minmax(0,1fr)_minmax(324px,340px)] [html[data-ads-allowed]_&]:lg:grid-rows-[auto_auto_auto_1fr]' : ''}`}
          >
            <div className="max-md:overflow-x-clip lg:col-start-1">
              <GameStage
                key={game.slug}
                game={game}
                look={lookOf(game.categories[0]?.slug)}
                picks={picks}
                hint={firstSentence(game.howToPlay) ?? firstSentence(game.description)}
                card={stageCard}
                sidewaysIcon={<Icon name="phone" size={22} className="shrink-0 rotate-90" />}
                exitFullscreenIcon={<Icon name="exitFullscreen" size={20} />}
              />
              {underStage}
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
            {ads ? (
              <AdSlot
                placement="game-below"
                shownAt={['lg', 'xl']}
                className="mt-6 lg:col-start-1 lg:self-start"
              />
            ) : null}
            {side ? (
              <div className="lg:col-start-1">
                <PlayNext games={playNext} wide />
              </div>
            ) : (
              <div
                className={`lg:col-start-2 lg:row-span-3 lg:row-start-1 ${besideAd ? '[html[data-ads-allowed]_&]:lg:row-[1/span_4]' : ''}`}
              >
                <PlayNext games={playNext} />
                {ads ? <AdSlot placement="game-side" className="mt-6" /> : null}
              </div>
            )}
            {ads ? (
              <AdSlot placement="game-below" shownAt={['phone', 'md']} className="mt-8 md:mt-12" />
            ) : null}
            {besideAd ? moreLikeThisSection : null}
          </div>
          {besideAd ? null : moreLikeThisSection}
          <AboutGame game={game} />
          <BackToGame icon={<Icon name="back" size={20} className="rotate-90" />} />
          <RememberGame game={game} />
          {ads ? <LazyAdsStart /> : null}
        </main>
      </ReportProvider>
    </GameSessionProvider>
  );
}
