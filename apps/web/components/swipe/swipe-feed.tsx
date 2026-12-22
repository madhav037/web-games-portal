'use client';

import type { ReportReason, SwipeGame } from '@wgp/api-contract';
import Link from 'next/link';
import {
  type ReactNode,
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import { deviceStorage } from '../../lib/device-list';
import { gameFrameAllow, gameFrameSandbox } from '../../lib/game-frame';
import { gamePath } from '../../lib/game-path';
import { readRecentGames, recentGame } from '../../lib/recent-games';
import { gameArt } from '../../lib/thumbnails';
import type { ActionIcons } from '../game/action-icons';
import { RememberGame } from '../game/remember-game';
import { usePlayEvents } from '../game/use-play-events';
import { Button } from '../ui/button';
import { CardActions } from './card-actions';
import { keepPlace, keptPlace } from './kept-place';
import { recentsLast } from './recents-last';
import { awayWhilePlaying, floatingSurface, SwipeShell } from './swipe-shell';
import { useDrag } from './use-drag';
import { useTouchTaps } from './use-touch-taps';

export type SwipeIcons = Record<
  'play' | 'next' | 'previous' | 'menu' | 'browse' | 'homeChoice' | 'again',
  ReactNode
> &
  ActionIcons;

type Place = { current: number; live: boolean; playing: boolean; moved: boolean };
type Side = 'left' | 'middle' | 'right';

const endTitle = 'That’s all for now';
const hintShownKey = 'swipe-hint-shown';
const posterSizes = '(min-width: 768px) 448px, 100vw';
const quietAfterMs = 1500;
const firstQuietAfterMs = 4200;
const hintMs = 3800;
const wheelGapMs = 420;
const settleShare = 0.2;
const edgeResistance = 0.25;
const sides: Side[] = ['left', 'middle', 'right'];
const sideClass: Record<Side, string> = {
  left: 'left-7.5',
  middle: 'left-1/2',
  right: 'left-[calc(100%-30px)]',
};

const lively = '(prefers-reduced-motion: no-preference)';

function watchMotion(change: () => void) {
  const query = matchMedia(lively);
  query.addEventListener('change', change);
  return () => query.removeEventListener('change', change);
}

function previewsAllowed() {
  const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
  return matchMedia(lively).matches && connection?.saveData !== true;
}

const usePreviewsAllowed = () => useSyncExternalStore(watchMotion, previewsAllowed, () => false);

const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value));

function Picture({ game, video }: { game: SwipeGame; video: boolean }) {
  const { src, srcSet } = gameArt(game);
  const [failed, setFailed] = useState(false);
  return (
    <div aria-hidden="true" className="absolute inset-0">
      <img
        src={src}
        srcSet={srcSet}
        sizes={posterSizes}
        alt=""
        className="absolute inset-0 size-full scale-120 object-cover opacity-55 blur-xl"
      />
      <div className="absolute inset-x-0 top-0 bottom-60 grid place-items-center">
        <img
          src={src}
          srcSet={srcSet}
          sizes={posterSizes}
          alt=""
          className="aspect-video w-full object-cover"
        />
      </div>
      {video && game.previewVideoUrl && !failed ? (
        <video
          src={game.previewVideoUrl}
          autoPlay
          muted
          loop
          playsInline
          onError={() => setFailed(true)}
          className="absolute inset-0 size-full object-cover"
        />
      ) : null}
      <div className="absolute inset-x-0 top-[55%] bottom-0 bg-linear-to-b from-transparent to-stage/60" />
    </div>
  );
}

function LiveFrame({ game, playing }: { game: SwipeGame; playing: boolean }) {
  const [loadedAt, setLoadedAt] = useState<number>();
  usePlayEvents(game.slug, loadedAt, 'swipe');
  return (
    <>
      <RememberGame game={recentGame(game)} />
      <iframe
        src={game.embedUrl}
        onLoad={() => setLoadedAt(Date.now())}
        title={`Play ${game.title}`}
        sandbox={gameFrameSandbox}
        allow={gameFrameAllow}
        className={`absolute inset-0 size-full border-0 bg-stage scheme-light ${playing ? '' : 'pointer-events-none'}`}
      />
    </>
  );
}

function InfoCard({
  game,
  live,
  away,
  withActions,
  reportReasons,
  onPlay,
  icons,
}: {
  game: SwipeGame;
  live: boolean;
  away: boolean;
  withActions: boolean;
  reportReasons: ReportReason[];
  onPlay: () => void;
  icons: SwipeIcons;
}) {
  const meta = [
    game.category?.name,
    game.likedPercent === null ? null : `${game.likedPercent}% liked`,
  ]
    .filter(Boolean)
    .join(' · ');
  const word = live ? 'Keep playing' : 'Play';
  return (
    <div
      data-card
      className={`absolute inset-x-3 bottom-[calc(92px+env(safe-area-inset-bottom))] z-10 rounded-lg px-3.5 pt-3.5 pb-2 ${floatingSurface} ${away ? awayWhilePlaying : ''}`}
    >
      <div className="flex items-center gap-3">
        <div className="flex-1">
          <h2 className="text-display-sm">
            <Link href={gamePath(game.slug)} prefetch={false} className="hover:underline">
              {game.title}
            </Link>
          </h2>
          {meta ? <p className="mt-1 text-sm leading-tight text-soft">{meta}</p> : null}
        </div>
        <Button variant="sun" onClick={onPlay} aria-label={`${word} ${game.title}`} data-play>
          {icons.play}
          {word}
        </Button>
      </div>
      {withActions ? (
        <CardActions game={game} reportReasons={reportReasons} icons={icons} />
      ) : (
        <div className="mt-2 h-11" />
      )}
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
    <div className="flex h-full w-full flex-col justify-center gap-4 px-5 pb-28">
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

function hintNotShownYet(): boolean {
  const storage = deviceStorage();
  if (!storage || storage.getItem(hintShownKey)) return false;
  storage.setItem(hintShownKey, '1');
  return true;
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
  const shell = useRef<HTMLElement>(null);
  const viewport = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLOListElement>(null);
  const grip = useRef<HTMLButtonElement>(null);
  const quietTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const hintTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const wheelAt = useRef(-Infinity);
  const wasPlaying = useRef(false);
  const jumping = useRef(false);
  const hintId = useId();
  const [games, setGames] = useState(serverOrder);
  const [place, setPlace] = useState<Place>({
    current: 0,
    live: false,
    playing: false,
    moved: false,
  });
  const [side, setSide] = useState<Side>('middle');
  const [quiet, setQuiet] = useState(false);
  const [hint, setHint] = useState(false);
  const previews = usePreviewsAllowed();
  const end = games.length;
  const { current, live, playing } = place;

  useEffect(() => {
    const kept = keptPlace(serverOrder);
    setGames(kept?.games ?? recentsLast(serverOrder, readRecentGames(deviceStorage())));
    if (!kept) return;
    jumping.current = true;
    setPlace((place) => ({ ...place, current: kept.current }));
  }, [serverOrder]);

  useEffect(() => {
    if (games !== serverOrder) keepPlace(games, current);
  }, [games, serverOrder, current]);

  useEffect(
    () => () => {
      clearTimeout(quietTimer.current);
      clearTimeout(hintTimer.current);
    },
    [],
  );

  useTouchTaps(shell);

  const placeTrack = useCallback(
    (dy: number) => {
      const list = track.current;
      if (!list) return;
      list.toggleAttribute('data-dragging', dy !== 0 || jumping.current);
      jumping.current = false;
      list.style.transform = `translate3d(0, calc(${-current * 100}% + ${dy}px), 0)`;
    },
    [current],
  );

  useEffect(() => placeTrack(0), [placeTrack]);

  const wake = useCallback((quietAfter: number) => {
    setQuiet(false);
    clearTimeout(quietTimer.current);
    quietTimer.current = setTimeout(() => setQuiet(true), quietAfter);
  }, []);

  const browse = useCallback(() => {
    setHint(false);
    setPlace((place) => ({ ...place, playing: false }));
  }, []);

  const go = useCallback(
    (to: number) => {
      const next = clamp(to, 0, end);
      setHint(false);
      if (next === current) {
        placeTrack(0);
        return setPlace((place) => ({ ...place, playing: false }));
      }
      if (viewport.current?.contains(document.activeElement)) {
        track.current?.children[next]?.querySelector('article')?.focus({ preventScroll: true });
      }
      setPlace({ current: next, live: false, playing: false, moved: true });
    },
    [current, end, placeTrack],
  );

  const play = useCallback(() => {
    if (current >= end || playing) return;
    const first = hintNotShownYet();
    setPlace((place) => ({ ...place, live: true, playing: true }));
    wake(first ? firstQuietAfterMs : quietAfterMs);
    if (!first) return;
    setHint(true);
    clearTimeout(hintTimer.current);
    hintTimer.current = setTimeout(() => setHint(false), hintMs);
  }, [current, end, playing, wake]);

  useEffect(() => {
    if (playing === wasPlaying.current) return;
    wasPlaying.current = playing;
    const focused = document.activeElement;
    if (playing && focused instanceof HTMLElement && viewport.current?.contains(focused)) {
      grip.current?.focus({ preventScroll: true });
    }
    if (!playing && focused === grip.current) {
      track.current?.children[current]
        ?.querySelector<HTMLElement>('[data-play]')
        ?.focus({ preventScroll: true });
    }
  }, [playing, current]);

  const drag = (dy: number) => {
    const pastEdge = (current === 0 && dy > 0) || (current === end && dy < 0);
    placeTrack(pastEdge ? dy * edgeResistance : dy);
  };

  const settle = (dy: number, fast: boolean) => {
    const far = Math.abs(dy) > (viewport.current?.clientHeight ?? 0) * settleShare;
    if (dy !== 0 && (fast || far)) go(current + (dy < 0 ? 1 : -1));
    else placeTrack(0);
  };

  useDrag(viewport, {
    onTap: (event) => {
      if (event.target instanceof Element && event.target.closest('button, a, [data-card]')) return;
      play();
    },
    onVertical: drag,
    onVerticalEnd: settle,
  });

  useDrag(grip, {
    onVertical: drag,
    onVerticalEnd: settle,
    onSideways: (x, done) => {
      const button = grip.current;
      const box = viewport.current?.getBoundingClientRect();
      if (!button || !box) return;
      const share = clamp((x - box.left) / box.width, 0, 1);
      button.style.transition = done ? '' : 'none';
      button.style.left = done ? '' : `${clamp(share * 100, 7, 93)}%`;
      if (!done) return wake(60_000);
      setSide(sides[Math.min(2, Math.floor(share * 3))] ?? 'middle');
      wake(quietAfterMs);
    },
  });

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
      if (event.shiftKey) return;
      if (
        event.target instanceof Element &&
        event.target.closest('input, textarea, select, [contenteditable], [role="dialog"], dialog')
      ) {
        return;
      }
      if (event.key === 'Escape' && playing) browse();
      else if (event.key === 'ArrowDown') go(current + 1);
      else if (event.key === 'ArrowUp') go(current - 1);
      else return;
      event.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [browse, current, go, playing]);

  useEffect(() => {
    const target = viewport.current;
    if (!target) return;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      if (event.timeStamp - wheelAt.current < wheelGapMs || Math.abs(event.deltaY) < 8) return;
      wheelAt.current = event.timeStamp;
      go(current + Math.sign(event.deltaY));
    };
    target.addEventListener('wheel', onWheel, { passive: false });
    return () => target.removeEventListener('wheel', onWheel);
  }, [current, go]);

  const atEnd = current >= end;
  const label = (index: number, title: string) => `Game ${index + 1} of ${end}: ${title}`;
  const currentGame = games[current];

  return (
    <SwipeShell
      ref={shell}
      playing={playing}
      side={
        <nav
          aria-label="Move through the games"
          className="flex flex-col items-center justify-center gap-4 justify-self-start max-md:absolute max-md:top-3 max-md:right-3 max-md:z-30 max-md:not-focus-within:sr-only"
        >
          <RoundButton
            label="Previous"
            icon={icons.previous}
            disabled={current === 0}
            onClick={() => go(current - 1)}
          />
          <RoundButton
            label="Next"
            icon={icons.next}
            disabled={atEnd}
            onClick={() => go(current + 1)}
          />
          <p className="text-sm max-md:hidden">or the ↑ ↓ keys</p>
        </nav>
      }
    >
      <div ref={viewport} className="relative flex-1 touch-none overflow-hidden select-none">
        <ol
          ref={track}
          className="absolute inset-0 flex flex-col motion-safe:transition-transform motion-safe:duration-[340ms] motion-safe:ease-sheet data-dragging:transition-none"
        >
          {games.map((game, index) => {
            const here = index === current;
            const near = Math.abs(index - current) <= 1;
            return (
              <li
                key={game.slug}
                inert={!here}
                className="relative h-full shrink-0 overflow-hidden"
              >
                <article aria-label={label(index, game.title)} tabIndex={-1} className="h-full">
                  {near ? <Picture game={game} video={here && previews && !live} /> : null}
                  {here && live ? <LiveFrame game={game} playing={playing} /> : null}
                  <InfoCard
                    game={game}
                    live={here && live}
                    away={here && playing}
                    withActions={here}
                    reportReasons={reportReasons}
                    onPlay={play}
                    icons={icons}
                  />
                </article>
              </li>
            );
          })}
          <li inert={!atEnd} className="h-full shrink-0">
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
                    <Button variant="outline" onClick={() => go(0)}>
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
      </div>
      <div
        className={`pointer-events-none absolute inset-x-0 bottom-0 z-30 h-12 ${playing ? '' : 'hidden'}`}
      >
        <p
          id={hintId}
          className={`absolute bottom-15.5 left-1/2 w-max max-w-[88%] -translate-x-1/2 rounded-md bg-panel px-3.5 py-2 text-center text-sm text-ink shadow-float motion-safe:transition-opacity ${hint ? '' : 'opacity-0'}`}
        >
          Tap the button for the menu, swipe up on it for the next game
        </p>
        <button
          ref={grip}
          type="button"
          aria-label="Menu"
          aria-describedby={hintId}
          onClick={browse}
          onPointerDown={() => wake(quietAfterMs)}
          className={`pointer-events-auto absolute bottom-[calc(4px+env(safe-area-inset-bottom))] grid size-11 -translate-x-1/2 touch-none place-items-center rounded-full focus-visible:opacity-100 motion-safe:transition-[left,opacity] motion-safe:duration-300 ${sideClass[side]} ${quiet ? 'opacity-40' : ''}`}
        >
          <span
            aria-hidden="true"
            className="absolute inset-[5px] rounded-full bg-bar ring-[1.5px] ring-white/80"
          />
          {icons.menu}
        </button>
      </div>
      <p role="status" className="sr-only">
        {place.moved ? (currentGame ? label(current, currentGame.title) : endTitle) : null}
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
      <SwipeShell>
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
      <SwipeShell>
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
