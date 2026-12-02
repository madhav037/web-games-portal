'use client';

import { useEffect, useState } from 'react';
import { siteName } from '../../lib/site';
import { Button } from '../ui/button';
import { Icon } from '../ui/icon';

type ShareState = 'idle' | 'copied' | 'failed';

const statusText: Record<ShareState, string> = {
  idle: '',
  copied: 'Link copied',
  failed: 'Could not copy the link',
};

function useShareGame(title: string) {
  const [state, setState] = useState<ShareState>('idle');

  useEffect(() => {
    if (state === 'idle') return;
    const reset = setTimeout(() => setState('idle'), 2500);
    return () => clearTimeout(reset);
  }, [state]);

  async function share() {
    const url = window.location.href.split('#')[0] ?? window.location.href;
    const data = { title, text: `Play ${title} with me on ${siteName}`, url };
    if (navigator.share && navigator.canShare?.(data) && matchMedia('(pointer: coarse)').matches) {
      await navigator.share(data).catch(() => undefined);
      return;
    }
    try {
      await navigator.clipboard.writeText(url);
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

export function ShareIconButton({ title }: { title: string }) {
  const { share, state } = useShareGame(title);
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

export function PlayWithMeButton({ title }: { title: string }) {
  const { share, state } = useShareGame(title);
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
