'use client';

import type { GameDetail, SimilarGame } from '@wgp/api-contract';
import { type CSSProperties, type ReactNode, useEffect, useRef, useState } from 'react';
import type { CategoryLook } from '../../lib/category-looks';
import { Button } from '../ui/button';
import { useGameSession } from './game-session';
import { usePlayEvents } from './use-play-events';
import { LazyQuickPicks } from './lazy-quick-picks';
import { TellUs } from './report-problem';
import type { WhatNextSheet } from './what-next-sheet';

const slowAfterMs = 10_000;
const whatNextAfterMs = 60_000;

const stageShapes = {
  landscape: 'max-md:aspect-[16/10.5]',
  tall: 'max-md:h-[min(76svh,170vw)]',
};

function firstSentence(text: string | null): string | null {
  if (!text) return null;
  const sentence = /^.*?[.!?](\s|$)/.exec(text)?.[0] ?? text;
  return sentence.trim();
}

function SidewaysHint({
  icon,
  onPlayFullscreen,
}: {
  icon: ReactNode;
  onPlayFullscreen: () => void;
}) {
  return (
    <div className="hidden items-center gap-2 rounded-md bg-white py-1.5 pr-1.5 pl-2.5 text-left text-on-brand max-md:portrait:flex">
      {icon}
      <span className="flex-1 text-xs font-extrabold">Turn your phone sideways</span>
      <Button variant="ink" onClick={onPlayFullscreen}>
        Play fullscreen
      </Button>
    </div>
  );
}

export function GameStage({
  game,
  look,
  picks,
  card,
  sidewaysIcon,
  exitFullscreenIcon,
}: {
  game: GameDetail;
  look: CategoryLook;
  picks: SimilarGame[];
  card?: ReactNode;
  sidewaysIcon: ReactNode;
  exitFullscreenIcon: ReactNode;
}) {
  const {
    stage,
    landscape,
    fullscreen,
    exitFullscreen,
    enterFullscreen,
    onFullscreenExit,
    setFullscreenTools,
  } = useGameSession();
  const frame = useRef<HTMLIFrameElement>(null);
  const [src, setSrc] = useState<string>();
  const [loadedAt, setLoadedAt] = useState<number>();
  const [slow, setSlow] = useState(false);
  const [focused, setFocused] = useState(false);
  const [Sheet, setSheet] = useState<typeof WhatNextSheet>();
  usePlayEvents(game.slug, loadedAt);

  useEffect(() => setSrc(game.embedUrl), [game.embedUrl]);

  useEffect(() => {
    if (loadedAt !== undefined) return;
    const timer = setTimeout(() => setSlow(true), slowAfterMs);
    return () => clearTimeout(timer);
  }, [loadedAt]);

  useEffect(() => {
    const trackFocus = () => setFocused(document.activeElement === frame.current);
    window.addEventListener('blur', trackFocus);
    window.addEventListener('focus', trackFocus);
    return () => {
      window.removeEventListener('blur', trackFocus);
      window.removeEventListener('focus', trackFocus);
    };
  }, []);

  useEffect(() => {
    onFullscreenExit.current = () => {
      const seenKey = `what-next:${game.slug}`;
      const playedLongEnough = loadedAt !== undefined && Date.now() - loadedAt >= whatNextAfterMs;
      if (!playedLongEnough || picks.length === 0 || sessionStorage.getItem(seenKey)) return;
      import('./what-next-sheet')
        .then((sheet) => {
          sessionStorage.setItem(seenKey, '1');
          setSheet(() => sheet.WhatNextSheet);
        })
        .catch((error: unknown) => console.warn('The What next sheet did not load', error));
    };
    return () => {
      onFullscreenExit.current = null;
    };
  }, [game.slug, loadedAt, picks.length, onFullscreenExit]);

  const loading = loadedAt === undefined;
  const hint = firstSentence(game.howToPlay) ?? firstSentence(game.description);

  return (
    <>
      <div
        ref={stage}
        data-fullscreen={fullscreen === 'off' ? undefined : fullscreen}
        style={{ '--cat': look.colour } as CSSProperties}
        className={`relative overflow-hidden bg-stage max-md:-mx-4 md:aspect-video md:rounded-lg md:shadow-lift ${
          landscape ? stageShapes.landscape : stageShapes.tall
        } ${loading ? '' : 'motion-safe:animate-stage-bounce'} data-fullscreen:aspect-auto data-fullscreen:h-dvh data-fullscreen:w-screen data-fullscreen:rounded-none data-[fullscreen=page]:fixed data-[fullscreen=page]:inset-0 data-[fullscreen=page]:z-50 data-[fullscreen=page]:m-0 data-[fullscreen=viewport]:fixed data-[fullscreen=viewport]:inset-0 data-[fullscreen=viewport]:z-50 data-[fullscreen=viewport]:m-0`}
      >
        <iframe
          ref={frame}
          src={src}
          onLoad={(event) => {
            if (event.currentTarget.getAttribute('src')) setLoadedAt(Date.now());
          }}
          title={`Play ${game.title}`}
          sandbox="allow-scripts allow-same-origin allow-popups allow-forms"
          allow="fullscreen; autoplay; gamepad"
          data-focused={focused || undefined}
          className="absolute inset-0 size-full border-0 bg-stage scheme-light focus:focus-ring data-focused:focus-ring"
        />

        {loading ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-1 bg-(--cat) px-4 text-center text-on-brand halftone">
            <span aria-hidden="true" className="sound-word motion-safe:animate-sound-pop">
              {look.sound}
            </span>
            <p role="status" className="font-display text-display-sm font-bold">
              Loading {game.title}
            </p>
            {hint ? (
              <p className="line-clamp-2 hidden max-w-[46ch] font-bold md:block">{hint}</p>
            ) : null}
            {landscape ? (
              <div className="absolute inset-x-2.5 bottom-2.5">
                <SidewaysHint icon={sidewaysIcon} onPlayFullscreen={enterFullscreen} />
              </div>
            ) : null}
          </div>
        ) : null}

        {loading && slow && picks.length > 0 ? (
          <div className="absolute inset-0 flex flex-col justify-end bg-stage/75 p-2.5 text-white motion-safe:animate-fade-in md:p-5">
            <p role="status" className="font-display text-display-sm font-bold md:text-display-lg">
              Taking a while? Try one of these
            </p>
            <p className="mt-0.5 mb-2 text-xs font-bold md:mb-3.5 md:text-base">
              {game.title} keeps loading in the background.
            </p>
            <LazyQuickPicks picks={picks} />
            <TellUs />
          </div>
        ) : null}

        {card}

        {fullscreen !== 'off' ? (
          <div className="absolute top-2.5 right-2.5 z-10 flex gap-2">
            <div ref={setFullscreenTools} className="contents" />
            <Button variant="ink" onClick={exitFullscreen}>
              {exitFullscreenIcon}
              Exit fullscreen
            </Button>
          </div>
        ) : null}
      </div>

      {landscape && !loading && fullscreen === 'off' ? (
        <div className="mt-2.5 md:hidden">
          <SidewaysHint icon={sidewaysIcon} onPlayFullscreen={enterFullscreen} />
        </div>
      ) : null}

      {Sheet ? (
        <Sheet
          games={picks}
          onBackToGame={() => {
            setSheet(undefined);
            frame.current?.focus();
          }}
        />
      ) : null}
    </>
  );
}
