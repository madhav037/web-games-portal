'use client';

import type { ChatAccess } from '@wgp/api-contract/rooms';
import { useRouter } from 'next/navigation';
import { type ReactNode, useState } from 'react';
import { lazyComponent } from '../../lib/lazy-component';
import { useSignedIn } from '../../lib/use-signed-in';
import { useSignInSheet } from '../account/use-sign-in-sheet';
import { Button } from '../ui/button';
import { StatusBubble } from '../ui/status-bubble';

const failed = "Couldn't make a room, try again";

const ChatAccessSheet = lazyComponent(() =>
  import('./chat-access-sheet').then((module) => module.ChatAccessSheet),
);

export function PlayWithFriendsButton({
  slug,
  icon,
  label = 'Play with friends',
  variant = 'outline',
}: {
  slug: string;
  icon: ReactNode;
  label?: string;
  variant?: 'outline' | 'ink';
}) {
  const router = useRouter();
  const signedIn = useSignedIn();
  const signInSheet = useSignInSheet();
  const [making, setMaking] = useState(false);
  const [status, setStatus] = useState('');
  const [suspended, setSuspended] = useState<ChatAccess>();

  const makeRoom = async () => {
    setMaking(signedIn);
    setStatus('');
    const next = await import('../../lib/start-room')
      .then(({ startRoom }) => startRoom(slug, signedIn))
      .catch(() => 'failed' as const);
    if (typeof next === 'object' && 'path' in next) return router.push(next.path);
    setMaking(false);
    if (typeof next === 'object') return setSuspended(next.suspended);
    if (next === 'sign-in') signInSheet.open('room');
    else setStatus(failed);
  };

  return (
    <span className="relative">
      <Button variant={variant} disabled={making} onClick={() => void makeRoom()}>
        {icon}
        {label}
      </Button>
      <StatusBubble text={status} />
      {signInSheet.sheet}
      {suspended ? (
        <ChatAccessSheet access={suspended} onClose={() => setSuspended(undefined)} />
      ) : null}
    </span>
  );
}
