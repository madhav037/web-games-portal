'use client';

import type { ChallengeLine, ChallengeLineKey } from '@wgp/api-contract';
import { useEffect, useId, useRef, useState } from 'react';
import { browserApi, defaultChallengeLine } from '../../lib/browser-api';
import { gamePath } from '../../lib/seo';
import { siteName } from '../../lib/site';
import { Button } from '../ui/button';
import { Icon } from '../ui/icon';

type ShareState = 'idle' | 'copied' | 'failed';

const statusText: Record<ShareState, string> = {
  idle: '',
  copied: 'Link copied',
  failed: 'Could not copy the link',
};

const createTimeoutMs = 3000;

type Shared = { title: string; text: string; url: string };

async function challengeOrGameLink(
  title: string,
  slug: string,
  messageKey: ChallengeLineKey,
): Promise<Shared> {
  try {
    const { url, message } = await browserApi(AbortSignal.timeout(createTimeoutMs)).createChallenge(
      {
        gameSlug: slug,
        messageKey,
      },
    );
    return { title, text: message, url };
  } catch {
    return {
      title,
      text: `Play ${title} with me on ${siteName}`,
      url: new URL(gamePath(slug), window.location.origin).href,
    };
  }
}

function useShareGame(title: string, slug: string) {
  const [state, setState] = useState<ShareState>('idle');

  useEffect(() => {
    if (state === 'idle') return;
    const reset = setTimeout(() => setState('idle'), 2500);
    return () => clearTimeout(reset);
  }, [state]);

  async function share(messageKey = defaultChallengeLine) {
    const data = await challengeOrGameLink(title, slug, messageKey);
    if (navigator.share && navigator.canShare?.(data) && matchMedia('(pointer: coarse)').matches) {
      await navigator.share(data).catch(() => undefined);
      return;
    }
    try {
      await navigator.clipboard.writeText(data.url);
      setState('copied');
    } catch {
      setState('failed');
    }
  }

  return { share, state };
}

function ShareStatus({ state }: { state: ShareState }) {
  return (
    <span role="status" className="sr-only">
      {statusText[state]}
    </span>
  );
}

type ShareProps = { title: string; slug: string };

export function ShareIconButton({ title, slug }: ShareProps) {
  const { share, state } = useShareGame(title, slug);
  return (
    <span className="relative">
      <Button
        variant="icon"
        tone="outline"
        aria-label="Share this game"
        onClick={() => void share()}
      >
        <Icon name={state === 'copied' ? 'check' : 'share'} size={20} />
      </Button>
      {state !== 'idle' ? (
        <span
          aria-hidden="true"
          className="absolute top-full right-0 z-10 mt-2 rounded-sm bg-bar px-2.5 py-1 text-xs font-extrabold whitespace-nowrap text-white motion-safe:animate-fade-in"
        >
          {statusText[state]}
        </span>
      ) : null}
      <ShareStatus state={state} />
    </span>
  );
}

const lineAnchor = '[anchor-name:--play-with-me]';
const anchoredPicker = [
  '[position-anchor:--play-with-me]',
  'md:supports-[position-area:bottom]:inset-auto',
  'md:supports-[position-area:bottom]:m-0',
  'md:supports-[position-area:bottom]:mt-2',
  'md:supports-[position-area:bottom]:[position-area:bottom_span-left]',
  'md:supports-[position-area:bottom]:[position-try-fallbacks:flip-block]',
].join(' ');

function LinePicker({
  id,
  lines,
  picked,
  onPick,
}: {
  id: string;
  lines: ChallengeLine[];
  picked: ChallengeLineKey;
  onPick: (key: ChallengeLineKey) => void;
}) {
  const popover = useRef<HTMLDivElement>(null);
  return (
    <div
      ref={popover}
      id={id}
      popover="auto"
      role="dialog"
      aria-labelledby={`${id}-title`}
      className={`fixed inset-x-0 top-auto bottom-0 m-0 w-full max-w-none rounded-t-xl border-0 bg-panel px-4 pt-4 pb-6 text-ink shadow-float backdrop:bg-stage/50 motion-safe:animate-sheet-up md:inset-0 md:m-auto md:h-fit md:w-80 md:rounded-lg md:border-line md:border-ink md:p-1.5 md:backdrop:bg-transparent ${anchoredPicker}`}
    >
      <p id={`${id}-title`} className="px-3 pb-2 text-sm font-extrabold text-soft md:pt-1.5">
        Pick your message
      </p>
      <ul>
        {lines.map((line) => (
          <li key={line.key}>
            <button
              type="button"
              aria-pressed={line.key === picked}
              onClick={() => {
                onPick(line.key);
                popover.current?.hidePopover();
              }}
              className="flex min-h-12 w-full items-center gap-2.5 rounded-md px-3 text-left font-display text-lg leading-tight font-bold hover:bg-skeleton focus-visible:bg-skeleton"
            >
              <Icon
                name="check"
                size={20}
                className={line.key === picked ? undefined : 'invisible'}
              />
              {line.text}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

type PlayWithMeProps = ShareProps & { lines: ChallengeLine[] };

export function PlayWithMeButton({ title, slug, lines }: PlayWithMeProps) {
  const { share, state } = useShareGame(title, slug);
  const [picked, setPicked] = useState(defaultChallengeLine);
  const pickerId = useId();
  const label = lines.find((line) => line.key === picked)?.text ?? 'Play this with me';
  return (
    <div>
      <div className={`flex ${lineAnchor}`}>
        <Button
          variant="sun"
          segment={lines.length > 0 ? 'start' : undefined}
          aria-describedby={`${pickerId}-hint`}
          onClick={() => void share(picked)}
        >
          <Icon name={state === 'copied' ? 'check' : 'friends'} size={20} />
          {state === 'copied'
            ? 'Link copied!'
            : state === 'failed'
              ? 'Couldn’t copy the link'
              : label}
        </Button>
        {lines.length > 0 ? (
          <Button
            variant="sun"
            segment="end"
            aria-label="Change the message"
            popoverTarget={pickerId}
          >
            <Icon name="chevron" size={20} />
          </Button>
        ) : null}
      </div>
      <span id={`${pickerId}-hint`} className="sr-only">
        Shares a link to this game with this message
      </span>
      {lines.length > 0 ? (
        <LinePicker id={pickerId} lines={lines} picked={picked} onPick={setPicked} />
      ) : null}
      <ShareStatus state={state} />
    </div>
  );
}
