'use client';

import type { Friend, Presence } from '@wgp/api-contract/friends';
import { useRef, useState } from 'react';
import { Button } from '../ui/button';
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
  const [confirming, setConfirming] = useState<'remove' | 'block'>();
  const removeButton = useRef<HTMLButtonElement>(null);
  const blockButton = useRef<HTMLButtonElement>(null);
  const { chatName } = friend;

  const cancel = () => {
    const opener = confirming === 'block' ? blockButton : removeButton;
    setConfirming(undefined);
    opener.current?.focus();
  };

  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-skeleton py-3 last:border-b-0">
      <FriendDisc chatName={chatName} />
      <span className="grid min-w-0 flex-[1_1_9rem] grid-cols-1 gap-0.5">
        <span className="font-display text-lg leading-tight font-bold wrap-anywhere">
          {chatName}
        </span>
        <PresenceLine presence={presence} />
      </span>
      <span className="flex flex-wrap gap-1.5">
        <Button
          ref={removeButton}
          variant="outline"
          size="sm"
          aria-expanded={confirming === 'remove'}
          onClick={() => setConfirming('remove')}
        >
          Remove<span className="sr-only"> {chatName}</span>
        </Button>
        <Button
          ref={blockButton}
          variant="outline"
          size="sm"
          aria-expanded={confirming === 'block'}
          onClick={() => setConfirming('block')}
        >
          Block<span className="sr-only"> {chatName}</span>
        </Button>
      </span>
      {confirming === 'remove' ? (
        <div className="basis-full">
          <InlineConfirm
            label={`Remove ${chatName}`}
            confirmLabel="Remove"
            busy={busy}
            onConfirm={onRemove}
            onCancel={cancel}
          >
            Remove {chatName} from your friends? You&apos;ll both leave each other&apos;s list. To
            be friends again, one of you sends a new link.
          </InlineConfirm>
        </div>
      ) : null}
      {confirming === 'block' ? (
        <div className="basis-full">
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
        </div>
      ) : null}
    </li>
  );
}
