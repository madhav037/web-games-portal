'use client';

import type { ReportReason, SwipeGame } from '@wgp/api-contract';
import { type MouseEvent, type ReactNode, useEffect, useRef, useState } from 'react';
import { firstSentence } from '../../lib/first-sentence';
import { gameFrameAllow, gameFrameSandbox } from '../../lib/game-frame';
import { lazyComponent } from '../../lib/lazy-component';
import { recentGame } from '../../lib/recent-games';
import { gameArt } from '../../lib/thumbnails';
import type { ActionIcons } from '../game/action-icons';
import { RememberGame } from '../game/remember-game';
import { usePlayEvents } from '../game/use-play-events';
import { Button } from '../ui/button';
import { swipeFeedMarker } from './swipe-feed-marker';

export type SwipeIcons = Record<'back' | 'home' | 'play' | 'next' | 'swipe', ReactNode> &
  ActionIcons;

type Place = { current: number; playing: boolean };

const CardActions = lazyComponent(() =>
  import('./card-actions').then(({ CardActions }) => CardActions),
);

const posterSizes = '(min-width: 768px) 448px, 100vw';

function Art({ game, className }: { game: SwipeGame; className: string }) {
  const { src, srcSet } = gameArt(game);
  return <img src={src} srcSet={srcSet} sizes={posterSizes} alt="" className={className} />;
}

function backInHistory(event: MouseEvent) {
  if (!document.referrer || new URL(document.referrer).origin !== location.origin) return;
  event.preventDefault();
  history.back();
}

function LiveFrame({ game }: { game: SwipeGame }) {
  const [loadedAt, setLoadedAt] = useState<number>();
  usePlayEvents(game.slug, loadedAt);
  return (
    <>
      <RememberGame game={recentGame(game)} />
      <iframe
        src={game.embedUrl}
        onLoad={() => setLoadedAt(Date.now())}
        title={`Play ${game.title}`}
        sandbox={gameFrameSandbox}
        allow={gameFrameAllow}
        className="min-h-0 w-full flex-1 border-0 bg-stage scheme-light"
      />
    </>
  );
}

function NextButton({
  next,
  onNext,
  icon,
}: {
  next: SwipeGame | undefined;
  onNext: () => void;
  icon: ReactNode;
}) {
  if (!next) return null;
  return (
    <Button variant="outline" size="sm" onClick={onNext} aria-label={`Next game: ${next.title}`}>
      Next
      {icon}
    </Button>
  );
}

function Poster({
  game,
  next,
  showArt,
  showNext,
  onPlay,
  onNext,
  icons,
}: {
  game: SwipeGame;
  next: SwipeGame | undefined;
  showArt: boolean;
  showNext: boolean;
  onPlay: () => void;
  onNext: () => void;
  icons: SwipeIcons;
}) {
  const hint = firstSentence(game.howToPlay);
  return (
    <div className="relative flex h-full flex-col overflow-hidden">
      {showArt ? (
        <Art
          game={game}
          className="absolute inset-0 size-full scale-120 object-cover opacity-55 blur-xl"
        />
      ) : null}
      <div className="relative flex flex-1 flex-col justify-center gap-3.5 px-5 pb-4">
        {showArt ? (
          <Art
            game={game}
            className="aspect-video w-full rounded-lg border-heavy border-white object-cover shadow-float"
          />
        ) : (
          <div className="aspect-video w-full rounded-lg bg-bar" />
        )}
        {game.likedPercent === null ? null : (
          <p className="text-sm font-extrabold">{game.likedPercent}% liked</p>
        )}
        <h2 className="text-display-xl">{game.title}</h2>
        {hint ? <p className="line-clamp-3 text-lg leading-snug">{hint}</p> : null}
        <div>
          <Button variant="sun" size="lg" onClick={onPlay} aria-label={`Play ${game.title}`}>
            {icons.play}
            Play
          </Button>
        </div>
      </div>
      {next && showNext ? (
        <button
          type="button"
          onClick={onNext}
          aria-label={`Next game: ${next.title}`}
          className="relative mx-3 flex h-13 shrink-0 items-center gap-2.5 overflow-hidden rounded-t-lg border-2 border-b-0 border-white/25 bg-bar px-3 pt-2 text-left text-sm font-extrabold"
        >
          <Art game={next} className="h-9 w-14 shrink-0 rounded-sm object-cover" />
          Next: {next.title}
        </button>
      ) : null}
    </div>
  );
}

function Playing({
  game,
  next,
  reportReasons,
  onNext,
  icons,
}: {
  game: SwipeGame;
  next: SwipeGame | undefined;
  reportReasons: ReportReason[];
  onNext: () => void;
  icons: SwipeIcons;
}) {
  return (
    <div className="flex h-full flex-col">
      <LiveFrame game={game} />
      <CardActions game={game} reportReasons={reportReasons} icons={icons} />
      <div className="relative flex min-h-18 shrink-0 touch-pan-y items-center gap-3 border-t border-white/20 bg-bar px-3 py-2.5">
        <span
          aria-hidden="true"
          className="absolute top-1.5 left-1/2 h-1.5 w-10 -translate-x-1/2 rounded-full bg-current opacity-45"
        />
        <p className="flex flex-1 items-center gap-2 text-sm font-extrabold">
          {icons.swipe}
          Swipe up here for the next game
        </p>
        <NextButton next={next} onNext={onNext} icon={icons.next} />
      </div>
    </div>
  );
}

export function SwipeFeed({
  games,
  reportReasons,
  icons,
}: {
  games: SwipeGame[];
  reportReasons: ReportReason[];
  icons: SwipeIcons;
}) {
  const list = useRef<HTMLOListElement>(null);
  const [place, setPlace] = useState<Place>({ current: 0, playing: false });

  useEffect(() => {
    const root = list.current;
    if (!root) return;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting || !(entry.target instanceof HTMLElement)) continue;
          const index = Number(entry.target.dataset.index);
          setPlace((place) =>
            index === place.current ? place : { current: index, playing: false },
          );
        }
      },
      { root, threshold: 0.6 },
    );
    for (const card of root.children) observer.observe(card);
    return () => observer.disconnect();
  }, []);

  const moveTo = (index: number) => {
    setPlace((place) => ({ ...place, playing: false }));
    list.current?.children[index]?.scrollIntoView({ block: 'start' });
  };

  return (
    <main
      data-swipe-feed={swipeFeedMarker}
      className="flex h-svh flex-col overflow-hidden bg-stage text-white"
    >
      <h1 className="sr-only">Swipe through games</h1>
      <header className="flex min-h-14 shrink-0 items-center gap-2.5 px-3 py-1.5">
        <Button variant="icon" tone="sun" href="/" onClick={backInHistory} aria-label="Back">
          {icons.back}
        </Button>
        <p className="flex-1 text-center font-extrabold tabular-nums">
          {games.length > 0 ? `${place.current + 1} of ${games.length}` : null}
        </p>
        <Button variant="icon" href="/" aria-label="Home">
          {icons.home}
        </Button>
      </header>
      {games.length === 0 ? (
        <div className="flex flex-1 flex-col items-start justify-center gap-4 px-5">
          <p className="text-display-md font-display font-bold">No games here yet.</p>
          <Button variant="outline" href="/browse">
            Browse all games
          </Button>
        </div>
      ) : (
        <ol
          ref={list}
          className="no-scrollbar min-h-0 w-full flex-1 snap-y snap-mandatory overflow-y-auto overscroll-contain motion-safe:scroll-smooth md:mx-auto md:max-w-md"
        >
          {games.map((game, index) => {
            const next = games[index + 1];
            const onNext = () => moveTo(index + 1);
            return (
              <li key={game.slug} data-index={index} className="h-full snap-start snap-always">
                <article aria-label={game.title} className="h-full">
                  {place.playing && place.current === index ? (
                    <Playing
                      game={game}
                      next={next}
                      reportReasons={reportReasons}
                      onNext={onNext}
                      icons={icons}
                    />
                  ) : (
                    <Poster
                      game={game}
                      next={next}
                      showArt={index <= place.current + 1}
                      showNext={index <= place.current}
                      onPlay={() => setPlace({ current: index, playing: true })}
                      onNext={onNext}
                      icons={icons}
                    />
                  )}
                </article>
              </li>
            );
          })}
        </ol>
      )}
    </main>
  );
}
