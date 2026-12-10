'use client';

import { ApiError } from '@wgp/api-contract';
import { useEffect, useState, useSyncExternalStore } from 'react';
import {
  forgetSignedIn,
  readSignedInLetter,
  rememberSignedIn,
  signedInKey,
  subscribeToSignedIn,
} from '../../lib/account';
import { browserApi } from '../../lib/browser-api';
import { deviceStorage } from '../../lib/recent-games';
import { Button } from '../ui/button';
import type { SignInSheet } from './sign-in-sheet';

const flagScript = `try{if(localStorage.getItem(${JSON.stringify(signedInKey)}))document.documentElement.dataset.signedIn=""}catch(e){}`;

export function SignedInFlag() {
  return <script dangerouslySetInnerHTML={{ __html: flagScript }} />;
}

const letterSnapshot = () => readSignedInLetter(deviceStorage());

export function AccountSlot() {
  const letter = useSyncExternalStore(subscribeToSignedIn, letterSnapshot, () => null);
  const [Sheet, setSheet] = useState<typeof SignInSheet>();

  useEffect(() => {
    if (!readSignedInLetter(deviceStorage())) return;
    const controller = new AbortController();
    browserApi(controller.signal)
      .getMe()
      .then(({ email }) => rememberSignedIn(deviceStorage(), email))
      .catch((error: unknown) => {
        if (error instanceof ApiError && error.code === 'NOT_SIGNED_IN') {
          forgetSignedIn(deviceStorage());
        }
      });
    return () => controller.abort();
  }, []);

  const openSignIn = () => {
    import('./sign-in-sheet')
      .then(({ SignInSheet: Loaded }) => setSheet(() => Loaded))
      .catch((error: unknown) => console.warn('The sign-in sheet did not load', error));
  };

  return (
    <div className="flex h-11 w-26 flex-none items-center justify-end">
      <div className="[html[data-signed-in]_&]:hidden">
        <Button variant="outline" size="sm" onClick={openSignIn}>
          Sign in
        </Button>
      </div>
      <div className="hidden [html[data-signed-in]_&]:block">
        <Button variant="avatar" href="/account" aria-label="Your account">
          {letter}
        </Button>
      </div>
      {Sheet ? <Sheet onClose={() => setSheet(undefined)} /> : null}
    </div>
  );
}
