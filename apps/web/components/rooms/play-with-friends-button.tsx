'use client';

import { ApiError } from '@wgp/api-contract';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { inviteHash, rememberAfterSignIn } from '../../lib/after-sign-in';
import { browserApi } from '../../lib/browser-api';
import { roomPath } from '../../lib/seo';
import { useSignedIn } from '../../lib/use-signed-in';
import { useSignInSheet } from '../account/use-sign-in-sheet';
import { Button } from '../ui/button';
import { Icon } from '../ui/icon';
import { StatusBubble } from '../ui/status-bubble';

const failed = "Couldn't make a room, try again";

export function PlayWithFriendsButton({ slug }: { slug: string }) {
  const router = useRouter();
  const signedIn = useSignedIn();
  const signInSheet = useSignInSheet();
  const [making, setMaking] = useState(false);
  const [status, setStatus] = useState('');

  const signInFirst = () => {
    rememberAfterSignIn({ createRoomFor: slug });
    signInSheet.open('room');
  };

  const makeRoom = async () => {
    if (!signedIn) return signInFirst();
    setMaking(true);
    setStatus('');
    try {
      const { code } = await browserApi().createRoom(slug);
      router.push(`${roomPath(code)}${inviteHash}`);
    } catch (error) {
      setMaking(false);
      if (error instanceof ApiError && error.code === 'NOT_SIGNED_IN') return signInFirst();
      setStatus(failed);
    }
  };

  return (
    <span className="relative">
      <Button variant="outline" disabled={making} onClick={() => void makeRoom()}>
        <Icon name="friends" size={20} />
        Play with friends
      </Button>
      <StatusBubble text={status} />
      {signInSheet.sheet}
    </span>
  );
}
