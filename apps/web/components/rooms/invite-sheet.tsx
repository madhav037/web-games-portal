'use client';

import { useEffect, useState } from 'react';
import { inviteHash } from '../../lib/after-sign-in';
import { roomPath } from '../../lib/room-path';
import { Button } from '../ui/button';
import { Icon } from '../ui/icon';
import { closeSheet, Sheet } from '../ui/sheet';

type Opened = 'on-arrival' | 'later' | null;

function useInviteHash(): [Opened, () => void] {
  const [opened, setOpened] = useState<Opened>(null);

  useEffect(() => {
    const asked = () => window.location.hash === inviteHash;
    if (asked()) setOpened('on-arrival');
    const read = () => setOpened(asked() ? 'later' : null);
    window.addEventListener('hashchange', read);
    return () => window.removeEventListener('hashchange', read);
  }, []);

  const close = () => {
    setOpened(null);
    history.replaceState(history.state, '', window.location.pathname + window.location.search);
  };
  return [opened, close];
}

export function InviteSheet({ code }: { code: string }) {
  const [opened, close] = useInviteHash();
  const [copied, setCopied] = useState(false);
  if (!opened) return null;

  const url = new URL(roomPath(code), window.location.origin).href;
  const canShare = typeof navigator.share === 'function';

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  return (
    <Sheet
      titleId="invite-title"
      title={opened === 'on-arrival' ? 'Your room is ready' : 'Invite friends'}
      onClose={close}
    >
      <div className="mt-2 grid gap-3.5">
        <p className="text-soft">
          Send this link to up to 7 friends. Only people with the link can join.
        </p>
        <div className="flex items-center gap-2 rounded-md border-line border-ink bg-panel p-1.5 pl-3.5">
          <span className="min-w-0 flex-1 truncate font-bold">{url}</span>
          <Button variant="ink" size="sm" onClick={() => void copy()}>
            <Icon name={copied ? 'check' : 'share'} size={18} />
            {copied ? 'Copied' : 'Copy'}
          </Button>
        </div>
        <span role="status" className="sr-only">
          {copied ? 'Link copied' : ''}
        </span>
        <div className="flex flex-wrap gap-3">
          {canShare ? (
            <Button
              variant="ink"
              onClick={() => void navigator.share({ url }).catch(() => undefined)}
            >
              <Icon name="share" size={20} />
              Share the link
            </Button>
          ) : null}
          <Button variant="outline" onClick={closeSheet}>
            Start playing
          </Button>
        </div>
      </div>
    </Sheet>
  );
}
