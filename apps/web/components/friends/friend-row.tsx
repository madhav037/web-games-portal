'use client';

import type { Friend, Presence } from '@wgp/api-contract/friends';
import { useEffect, useRef, useState } from 'react';
import { Button } from '../ui/button';
import { Icon } from '../ui/icon';
import { InlineConfirm } from '../ui/inline-confirm';
import { FriendDisc } from './friend-disc';
import { PresenceLine } from './presence-line';

export function FriendRow({
  friend,
  presence,
  busy,
  onRemove,
  onBlock,
}: {
  friend: Friend;
  presence: Presence;
  busy: boolean;
  onRemove: () => void;
  onBlock: () => void;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [confirming, setConfirming] = useState<'remove' | 'block'>();
  const toggle = useRef<HTMLButtonElement>(null);
  const firstItem = useRef<HTMLButtonElement>(null);
  const { chatName } = friend;

  useEffect(() => {
    if (menuOpen) firstItem.current?.focus();
  }, [menuOpen]);

  const closeMenu = () => {
    setMenuOpen(false);
    toggle.current?.focus();
  };

  const confirm = (action: 'remove' | 'block') => {
    setMenuOpen(false);
    setConfirming(action);
  };

  const cancel = () => {
    setConfirming(undefined);
    toggle.current?.focus();
  };

  const itemClass =
    'flex min-h-11 items-center gap-2 rounded-sm px-3 font-bold hover:bg-skeleton focus-visible:bg-skeleton';

  return (
    <li className="grid gap-2">
      <div
        className="relative flex items-center gap-3"
        onKeyDown={(event) => {
          if (event.key === 'Escape' && menuOpen) closeMenu();
        }}
        onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget)) setMenuOpen(false);
        }}
      >
        <FriendDisc chatName={chatName} />
        <span className="grid min-w-0 flex-1 gap-0.5">
          <span className="font-extrabold break-words">{chatName}</span>
          <PresenceLine presence={presence} />
        </span>
        <Button
          ref={toggle}
          variant="icon"
          aria-label={`Options for ${chatName}`}
          aria-haspopup="menu"
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen((open) => !open)}
        >
          <Icon name="more" size={22} />
        </Button>
        {menuOpen ? (
          <div
            role="menu"
            aria-label={`Options for ${chatName}`}
            className="absolute top-full right-0 z-10 grid rounded-md border-line border-ink bg-panel p-1 shadow-float"
          >
            <button
              ref={firstItem}
              type="button"
              role="menuitem"
              className={itemClass}
              onClick={() => confirm('remove')}
            >
              <Icon name="unfriend" size={18} />
              Remove {chatName}
            </button>
            <button
              type="button"
              role="menuitem"
              className={itemClass}
              onClick={() => confirm('block')}
            >
              <Icon name="report" size={18} />
              Block {chatName}
            </button>
          </div>
        ) : null}
      </div>
      {confirming === 'block' ? (
        <InlineConfirm
          label={`Block ${chatName}`}
          confirmLabel="Block"
          busy={busy}
          onConfirm={onBlock}
          onCancel={cancel}
        >
          Block {chatName}? You&apos;ll leave each other&apos;s friends list, and {chatName}{' '}
          can&apos;t send you messages, friend links or room invites. {chatName} isn&apos;t told.
        </InlineConfirm>
      ) : null}
      {confirming === 'remove' ? (
        <InlineConfirm
          label={`Remove ${chatName}`}
          confirmLabel="Remove"
          busy={busy}
          onConfirm={onRemove}
          onCancel={cancel}
        >
          Remove {chatName} from your friends? You&apos;ll both leave each other&apos;s list. To be
          friends again, one of you sends a new link.
        </InlineConfirm>
      ) : null}
    </li>
  );
}
