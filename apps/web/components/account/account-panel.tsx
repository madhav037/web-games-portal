'use client';

import { ApiError } from '@wgp/api-contract';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { avatarLetter, forgetSignedIn, rememberSignedIn } from '../../lib/account';
import { browserApi } from '../../lib/browser-api';
import { deviceStorage } from '../../lib/recent-games';
import { Button } from '../ui/button';
import { Card } from '../ui/card';
import { failureMessage } from './email-link-form';

type State =
  | { name: 'loading' }
  | { name: 'signed-in'; email: string | null }
  | { name: 'guest' }
  | { name: 'failed'; message: string };

export function AccountPanel() {
  const router = useRouter();
  const [state, setState] = useState<State>({ name: 'loading' });
  const [failure, setFailure] = useState<string>();

  useEffect(() => {
    const controller = new AbortController();
    browserApi(controller.signal)
      .getMe()
      .then(({ email }) => {
        rememberSignedIn(deviceStorage(), email);
        setState({ name: 'signed-in', email });
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        if (error instanceof ApiError && error.code === 'NOT_SIGNED_IN') {
          forgetSignedIn(deviceStorage());
          return setState({ name: 'guest' });
        }
        setState({ name: 'failed', message: failureMessage(error) });
      });
    return () => controller.abort();
  }, []);

  const signOut = async () => {
    setFailure(undefined);
    try {
      await browserApi().signOut();
      forgetSignedIn(deviceStorage());
      router.replace('/');
    } catch (error) {
      setFailure(failureMessage(error));
    }
  };

  if (state.name === 'loading') {
    return (
      <div aria-busy="true" className="h-24 rounded-lg bg-skeleton motion-safe:animate-skeleton" />
    );
  }
  if (state.name === 'guest') {
    return (
      <Card>
        <p>You're not signed in on this device. Tap "Sign in" at the top to sign in.</p>
      </Card>
    );
  }
  if (state.name === 'failed') {
    return (
      <Card>
        <p role="alert">{state.message}</p>
      </Card>
    );
  }
  return (
    <div className="grid gap-3.5">
      <Card className="grid-cols-[auto_1fr] items-center">
        <span
          aria-hidden="true"
          className="grid size-11 flex-none place-items-center rounded-full border-line border-on-brand font-display text-xl sun-surface"
        >
          {avatarLetter(state.email)}
        </span>
        <div className="min-w-0">
          <p className="text-sm text-soft">Signed in as</p>
          <p className="font-extrabold break-all">{state.email}</p>
        </div>
      </Card>
      <Card>
        <h2 className="text-display-sm">Sign out</h2>
        <p className="text-soft">Signing out ends your sign-in on this device.</p>
        {failure ? (
          <p role="alert" className="text-sm font-bold">
            {failure}
          </p>
        ) : null}
        <div>
          <Button variant="outline" onClick={() => void signOut()}>
            Sign out
          </Button>
        </div>
      </Card>
    </div>
  );
}
