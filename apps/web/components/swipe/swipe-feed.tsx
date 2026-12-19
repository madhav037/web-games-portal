'use client';

import type { ReportReason, SwipeGame } from '@wgp/api-contract';
import { type ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import { firstSentence } from '../../lib/first-sentence';
import { gameFrameAllow, gameFrameSandbox } from '../../lib/game-frame';
import { lazyComponent } from '../../lib/lazy-component';
import { deviceStorage } from '../../lib/device-list';
import { readRecentGames, recentGame } from '../../lib/recent-games';
import { gameArt } from '../../lib/thumbnails';
import type { ActionIcons } from '../game/action-icons';
import { RememberGame } from '../game/remember-game';
import { usePlayEvents } from '../game/use-play-events';
import { Button } from '../ui/button';
import { recentsLast } from './recents-last';
import { SwipeShell } from './swipe-shell';

export type SwipeIcons = Record<
  'back' | 'home' | 'play' | 'next' | 'previous' | 'swipe' | 'browse' | 'homeChoice' | 'again',
  ReactNode
> &
  ActionIcons;

type Place = { current: number; playing: boolean; moved: boolean };

const endTitle = 'That’s all for now';

const CardActions = lazyComponent(() =>
  import('./card-actions').then(({ CardActions }) => CardActions),
);

const posterSizes = '(min-width: 768px) 448px, 100vw';

function Art({ game, className }: { game: SwipeGame; className: string }) {
  const { src, srcSet } = gameArt(game);
  return <img src={src} srcSet={srcSet} sizes={posterSizes} alt="" className={className} />;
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
  return (
    <Button
      variant="outline"
      size="sm"
      onClick={onNext}
      aria-label={next ? `Next game: ${next.title}` : 'Next: the end of the feed'}
    >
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

function Message({
  title,
  children,
  choices,
}: {
  title: string;
  children: ReactNode;
  choices: ReactNode;
}) {
  return (
    <div className="flex h-full w-full flex-1 flex-col justify-center gap-4 px-5 md:mx-auto md:max-w-md">
      <h2 className="text-display-md font-display font-bold">{title}</h2>
      <p className="text-lg leading-snug">{children}</p>
      <div className="flex flex-col gap-3 *:w-full">{choices}</div>
    </div>
  );
}

function RoundButton({
  label,
  icon,
  disabled,
  onClick,
}: {
  label: string;
  icon: ReactNode;
  disabled: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="flex flex-col items-center gap-1.5 rounded-lg text-sm font-extrabold disabled:opacity-40"
    >
      <span className="grid size-16 place-items-center rounded-full border-line border-white">
        {icon}
      </span>
      {label}
    </button>
  );
}

function Feed({
  games: serverOrder,
  reportReasons,
  icons,
}: {
  games: SwipeGame[];
  reportReasons: ReportReason[];
  icons: SwipeIcons;
}) {
  const list = useRef<HTMLOListElement>(null);
  const [games, setGames] = useState(serverOrder);
  const [place, setPlace] = useState<Place>({ current: 0, playing: false, moved: false });
  const end = games.length;

  useEffect(() => {
    setGames(recentsLast(serverOrder, readRecentGames(deviceStorage())));
  }, [serverOrder]);

  useEffect(() => {
    const root = list.current;
    if (!root) return;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting || !(entry.target instanceof HTMLElement)) continue;
          const index = Number(entry.target.dataset.index);
          setPlace((place) =>
            index === place.current ? place : { current: index, playing: false, moved: true },
          );
        }
      },
      { root, threshold: 0.6 },
    );
    for (const card of root.children) observer.observe(card);
    return () => observer.disconnect();
  }, []);

  const moveTo = useCallback(
    (index: number) => {
      const root = list.current;
      const target = root?.children[Math.max(0, Math.min(index, end))];
      if (!root || !(target instanceof HTMLElement)) return;
      setPlace((place) => ({ ...place, playing: false }));
      if (root.contains(document.activeElement)) {
        target.querySelector('article')?.focus({ preventScroll: true });
      }
      target.scrollIntoView({ block: 'start' });
    },
    [end],
  );

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const step = event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0;
      if (step === 0 || event.defaultPrevented) return;
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      if (
        event.target instanceof Element &&
        event.target.closest('input, textarea, select, [contenteditable], [role="dialog"], dialog')
      ) {
        return;
      }
      event.preventDefault();
      moveTo(place.current + step);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [moveTo, place.current]);

  const atEnd = place.current >= end;
  const label = (index: number, title: string) => `Game ${index + 1} of ${end}: ${title}`;
  const current = games[place.current];

  return (
    <SwipeShell
      icons={icons}
      position={atEnd ? `End · ${end} of ${end}` : `${place.current + 1} of ${end}`}
    >
      <div className="flex min-h-0 flex-1 md:grid md:grid-cols-[1fr_minmax(0,28rem)_1fr] md:grid-rows-[minmax(0,1fr)] md:gap-10">
        <ol
          ref={list}
          className="no-scrollbar min-h-0 w-full flex-1 snap-y snap-mandatory overflow-y-auto overscroll-contain motion-safe:scroll-smooth md:col-start-2"
        >
          {games.map((game, index) => {
            const next = games[index + 1];
            const onNext = () => moveTo(index + 1);
            return (
              <li key={game.slug} data-index={index} className="h-full snap-start snap-always">
                <article aria-label={label(index, game.title)} tabIndex={-1} className="h-full">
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
                      onPlay={() =>
                        setPlace((place) => ({ ...place, current: index, playing: true }))
                      }
                      onNext={onNext}
                      icons={icons}
                    />
                  )}
                </article>
              </li>
            );
          })}
          <li data-index={end} className="h-full snap-start snap-always">
            <article aria-label={endTitle} tabIndex={-1} className="flex h-full">
              <Message
                title={endTitle}
                choices={
                  <>
                    <Button variant="outline" href="/browse">
                      {icons.browse}
                      Browse all games
                    </Button>
                    <Button variant="outline" href="/">
                      {icons.homeChoice}
                      Home
                    </Button>
                    <Button variant="outline" onClick={() => moveTo(0)}>
                      {icons.again}
                      Start again
                    </Button>
                  </>
                }
              >
                You have seen all {end} games in the feed. Pick where to go next.
              </Message>
            </article>
          </li>
        </ol>
        <nav
          aria-label="Move through the games"
          className="hidden flex-col items-center justify-center gap-4 justify-self-start md:flex"
        >
          <RoundButton
            label="Previous"
            icon={icons.previous}
            disabled={place.current === 0}
            onClick={() => moveTo(place.current - 1)}
          />
          <RoundButton
            label="Next"
            icon={icons.next}
            disabled={atEnd}
            onClick={() => moveTo(place.current + 1)}
          />
          <p className="text-sm">or the ↑ ↓ keys</p>
        </nav>
      </div>
      <p role="status" className="sr-only">
        {place.moved ? (current ? label(place.current, current.title) : endTitle) : null}
      </p>
    </SwipeShell>
  );
}

export function SwipeFeed({
  games,
  reportReasons,
  icons,
}: {
  games: SwipeGame[] | undefined;
  reportReasons: ReportReason[];
  icons: SwipeIcons;
}) {
  if (!games) {
    return (
      <SwipeShell icons={icons} position={null}>
        <Message
          title="Couldn’t load the games"
          choices={
            <>
              <Button variant="outline" onClick={() => location.reload()}>
                {icons.again}
                Try again
              </Button>
              <Button variant="outline" href="/library">
                Library
              </Button>
            </>
          }
        >
          Check your connection, then try again. Games you played recently are in your Library.
        </Message>
      </SwipeShell>
    );
  }
  if (games.length === 0) {
    return (
      <SwipeShell icons={icons} position={null}>
        <Message
          title="No games here yet"
          choices={
            <Button variant="outline" href="/browse">
              {icons.browse}
              Browse all games
            </Button>
          }
        >
          We are still trying games on phones to pick the ones that play well with a swipe. Every
          game is on Browse in the meantime.
        </Message>
      </SwipeShell>
    );
  }
  return <Feed games={games} reportReasons={reportReasons} icons={icons} />;
}
