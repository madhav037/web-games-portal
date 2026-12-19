'use client';

import { useRouter } from 'next/navigation';
import { type ReactNode, useState } from 'react';
import { useSignedIn } from '../../lib/use-signed-in';
import { useSignInSheet } from '../account/use-sign-in-sheet';
import { Button } from '../ui/button';
import { StatusBubble } from '../ui/status-bubble';

const failed = "Couldn't make a room, try again";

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

  const makeRoom = async () => {
    setMaking(signedIn);
    setStatus('');
    const next = await import('../../lib/start-room')
      .then(({ startRoom }) => startRoom(slug, signedIn))
      .catch(() => 'failed' as const);
    if (typeof next === 'object') return router.push(next.path);
    setMaking(false);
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
    </span>
  );
}
