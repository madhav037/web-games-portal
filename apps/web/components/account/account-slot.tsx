'use client';

import { usePathname } from 'next/navigation';
import { useEffect, useSyncExternalStore } from 'react';
import { readSignedInLetter, subscribeToSignedIn } from '../../lib/account';
import { deviceStorage } from '../../lib/device-list';
import { Button } from '../ui/button';
import { useSignInSheet } from './use-sign-in-sheet';

const letterSnapshot = () => readSignedInLetter(deviceStorage());

export function AccountSlot() {
  const letter = useSyncExternalStore(subscribeToSignedIn, letterSnapshot, () => null);
  const signIn = useSignInSheet();
  const signedIn = letter !== null;
  const pageHasOwnSignIn = usePathname() === '/sign-in/confirm';

  useEffect(() => {
    if (!readSignedInLetter(deviceStorage())) return;
    const controller = new AbortController();
    import('../../lib/account-sync')
      .then(({ confirmSignedIn }) => confirmSignedIn(controller.signal))
      .catch(() => undefined);
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (!signedIn) return;
    import('../../lib/account-sync')
      .then(({ savePendingFavorite }) => savePendingFavorite())
      .catch(() => undefined);
  }, [signedIn]);

  return (
    <div className="flex h-11 w-22 flex-none items-center justify-end md:w-26">
      {pageHasOwnSignIn ? null : (
        <div className="[html[data-signed-in]_&]:hidden">
          <Button variant="outline" size="sm" onClick={() => signIn.open()}>
            Log in
          </Button>
        </div>
      )}
      <div className="hidden [html[data-signed-in]_&]:block">
        <Button variant="avatar" href="/account" aria-label="Your account">
          {letter}
        </Button>
      </div>
      {signIn.sheet}
    </div>
  );
}
