'use client';

import { ApiError } from '@wgp/api-contract/api-error';
import { useEffect, useSyncExternalStore } from 'react';
import {
  forgetSignedIn,
  readSignedInLetter,
  rememberSignedIn,
  subscribeToSignedIn,
} from '../../lib/account';
import { browserApi } from '../../lib/browser-api';
import { deviceStorage } from '../../lib/device-list';
import { takePendingFavorite } from '../../lib/favorites';
import { Button } from '../ui/button';
import { useSignInSheet } from './use-sign-in-sheet';

const letterSnapshot = () => readSignedInLetter(deviceStorage());

export function AccountSlot() {
  const letter = useSyncExternalStore(subscribeToSignedIn, letterSnapshot, () => null);
  const signIn = useSignInSheet();
  const signedIn = letter !== null;

  useEffect(() => {
    if (!readSignedInLetter(deviceStorage())) return;
    const controller = new AbortController();
    browserApi(controller.signal)
      .then((api) => api.getMe())
      .then(({ email }) => rememberSignedIn(deviceStorage(), email))
      .catch((error: unknown) => {
        if (error instanceof ApiError && error.code === 'NOT_SIGNED_IN') {
          forgetSignedIn(deviceStorage());
        }
      });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    const slug = signedIn ? takePendingFavorite(deviceStorage()) : undefined;
    if (!slug) return;
    browserApi()
      .then((api) => api.addFavorite(slug))
      .catch((error: unknown) =>
        console.warn('The Favorite asked for before sign-in was not saved', error),
      );
  }, [signedIn]);

  return (
    <div className="flex h-11 w-26 flex-none items-center justify-end">
      <div className="[html[data-signed-in]_&]:hidden">
        <Button variant="outline" size="sm" onClick={() => signIn.open()}>
          Sign in
        </Button>
      </div>
      <div className="hidden [html[data-signed-in]_&]:block">
        <Button variant="avatar" href="/account" aria-label="Your account">
          {letter}
        </Button>
      </div>
      {signIn.sheet}
    </div>
  );
}
