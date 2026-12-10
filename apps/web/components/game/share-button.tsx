'use client';

import { useEffect, useState } from 'react';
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

async function challengeOrGameLink(title: string, slug: string): Promise<Shared> {
  try {
    const { url, message } = await browserApi(AbortSignal.timeout(createTimeoutMs)).createChallenge(
      {
        gameSlug: slug,
        messageKey: defaultChallengeLine,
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

  async function share() {
    const data = await challengeOrGameLink(title, slug);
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

export function PlayWithMeButton({ title, slug }: ShareProps) {
  const { share, state } = useShareGame(title, slug);
  return (
    <div>
      <Button variant="sun" onClick={() => void share()}>
        <Icon name={state === 'copied' ? 'check' : 'friends'} size={20} />
        {state === 'copied'
          ? 'Link copied!'
          : state === 'failed'
            ? 'Couldn’t copy the link'
            : 'Play this with me'}
      </Button>
      <ShareStatus state={state} />
    </div>
  );
}
