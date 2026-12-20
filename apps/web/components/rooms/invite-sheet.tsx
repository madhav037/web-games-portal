'use client';

import { Link2 } from 'lucide-react';
import { useEffect, useId, useState } from 'react';
import { inviteHash } from '../../lib/after-sign-in';
import { roomPath } from '../../lib/room-path';
import { Button } from '../ui/button';
import { Icon } from '../ui/icon';
import { closeSheet, Sheet } from '../ui/sheet';
import { FriendsPanel } from './invite-friends-panel';
import { PlayWithFriendsButton } from './play-with-friends-button';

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

type Tab = 'link' | 'friends';

const tabs: { id: Tab; label: string }[] = [
  { id: 'link', label: 'Send the link' },
  { id: 'friends', label: 'Your friends' },
];

export function InviteSheet({
  code,
  memberIds,
  newRoomFor,
}: {
  code: string;
  memberIds?: string[];
  newRoomFor?: string;
}) {
  const [opened, close] = useInviteHash();
  const [tab, setTab] = useState<Tab>('link');
  const baseId = useId();
  if (!opened) return null;
  if (newRoomFor) {
    return (
      <Sheet titleId="invite-title" title="This room has closed" onClose={close}>
        <p className="mt-2 mb-3.5 text-soft">
          Its link only opens the game now. Start a new room to invite your friends.
        </p>
        <PlayWithFriendsButton
          slug={newRoomFor}
          icon={<Icon name="friends" size={20} />}
          label="Start a new room"
        />
      </Sheet>
    );
  }

  const title = opened === 'on-arrival' ? 'Your room is ready' : 'Invite friends';
  if (!memberIds) {
    return (
      <Sheet titleId="invite-title" title={title} onClose={close}>
        <LinkPanel code={code} />
      </Sheet>
    );
  }

  const tabId = (id: Tab) => `${baseId}-${id}-tab`;
  const panelId = (id: Tab) => `${baseId}-${id}-panel`;
  const select = (id: Tab) => {
    setTab(id);
    document.getElementById(tabId(id))?.focus();
  };

  return (
    <Sheet titleId="invite-title" title={title} onClose={close}>
      <div
        role="tablist"
        aria-label="How to invite"
        className="mt-3 flex gap-1"
        onKeyDown={(event) => {
          if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
          event.preventDefault();
          select(tab === 'link' ? 'friends' : 'link');
        }}
      >
        {tabs.map(({ id, label }) => (
          <button
            key={id}
            id={tabId(id)}
            type="button"
            role="tab"
            aria-selected={tab === id}
            aria-controls={panelId(id)}
            tabIndex={tab === id ? 0 : -1}
            onClick={() => setTab(id)}
            className="inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-full font-display font-bold whitespace-nowrap aria-selected:bg-bar aria-selected:text-white"
          >
            {id === 'link' ? (
              <Link2 size={18} strokeWidth={2.5} aria-hidden="true" />
            ) : (
              <Icon name="friends" size={18} />
            )}
            {label}
          </button>
        ))}
      </div>
      <div id={panelId(tab)} role="tabpanel" aria-labelledby={tabId(tab)}>
        {tab === 'link' ? (
          <LinkPanel code={code} />
        ) : (
          <FriendsPanel code={code} memberIds={memberIds} />
        )}
      </div>
    </Sheet>
  );
}

function LinkPanel({ code }: { code: string }) {
  const [copied, setCopied] = useState(false);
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
    <div className="mt-2 grid grid-cols-1 gap-3.5">
      <p className="text-soft">
        Send this link to up to 7 friends. Only people with the link can join.
      </p>
      <p className="text-sm text-soft">
        Everyone plays on their own screen and talks in the room. To meet inside an online game,
        share that game&apos;s own room code in the chat.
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
  );
}
