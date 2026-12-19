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
}: {
  friend: Friend;
  presence: Presence;
  busy: boolean;
  onRemove: () => void;
}) {
  const [confirming, setConfirming] = useState(false);
  const removeButton = useRef<HTMLButtonElement>(null);
  const { chatName } = friend;

  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-skeleton py-3 last:border-b-0">
      <FriendDisc chatName={chatName} />
      <span className="grid min-w-0 flex-1 gap-0.5">
        <span className="font-display text-lg leading-tight font-bold break-words">{chatName}</span>
        <PresenceLine presence={presence} />
      </span>
      <span className="flex flex-wrap gap-1.5">
        <Button
          ref={removeButton}
          variant="outline"
          size="sm"
          aria-expanded={confirming}
          onClick={() => setConfirming(true)}
        >
          Remove<span className="sr-only"> {chatName}</span>
        </Button>
      </span>
      {confirming ? (
        <div className="basis-full">
          <InlineConfirm
            label={`Remove ${chatName}`}
            confirmLabel="Remove"
            busy={busy}
            onConfirm={onRemove}
            onCancel={() => {
              setConfirming(false);
              removeButton.current?.focus();
            }}
          >
            Remove {chatName} from your friends? You&apos;ll both leave each other&apos;s list. To
            be friends again, one of you sends a new link.
          </InlineConfirm>
        </div>
      ) : null}
    </li>
  );
}
