'use client';

import { ApiError } from '@wgp/api-contract/api-error';
import { useRouter } from 'next/navigation';
import { useEffect, useId, useState } from 'react';
import { avatarLetter, forgetSignedIn, rememberSignedIn } from '../../lib/account';
import { browserApi } from '../../lib/browser-api';
import { deviceStorage } from '../../lib/device-list';
import { friendsPath } from '../../lib/friend-path';
import { Button } from '../ui/button';
import { Card } from '../ui/card';
import { Icon } from '../ui/icon';
import { closeSheet, Sheet } from '../ui/sheet';
import { BlockedPlayers } from './blocked-players';
import { failureMessage } from './email-link-form';

type State =
  | { name: 'loading' }
  | { name: 'signed-in'; email: string | null }
  | { name: 'guest' }
  | { name: 'deleted' }
  | { name: 'failed'; message: string };

export function AccountPanel({ friendRooms }: { friendRooms: boolean }) {
  const router = useRouter();
  const [state, setState] = useState<State>({ name: 'loading' });
  const [failure, setFailure] = useState<string>();
  const [confirming, setConfirming] = useState(false);
  const confirmTitleId = useId();

  useEffect(() => {
    const controller = new AbortController();
    browserApi(controller.signal)
      .then((api) => api.getMe())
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

  const leave = async (end: () => Promise<void>, then: () => void) => {
    setFailure(undefined);
    try {
      await end();
      forgetSignedIn(deviceStorage());
      then();
    } catch (error) {
      setFailure(failureMessage(error));
    }
  };
  const goHome = () => router.replace('/');
  const signOut = () => leave(() => browserApi().then((api) => api.signOut()), goHome);
  const signOutEverywhere = () =>
    leave(() => browserApi().then((api) => api.signOutEverywhere()), goHome);
  const deleteAccount = () =>
    leave(
      () => browserApi().then((api) => api.deleteAccount()),
      () => setState({ name: 'deleted' }),
    );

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
  if (state.name === 'deleted') {
    return (
      <Card>
        <h2 className="text-display-lg">Your account is deleted</h2>
        <p>
          Everything listed is erased and you're signed out on every device. The games are all still
          here.
        </p>
        <div>
          <Button variant="sun" href="/">
            Back to the games
          </Button>
        </div>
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
      {friendRooms ? (
        <Card>
          <h2 className="text-display-sm">Friends</h2>
          <p className="text-soft">People you added with a friend link.</p>
          <div>
            <Button variant="outline" href={friendsPath}>
              <Icon name="friends" size={20} />
              Open Friends
            </Button>
          </div>
        </Card>
      ) : null}
      <Card>
        <h2 className="text-display-sm">Sign out</h2>
        <p className="text-soft">
          Signing out clears Recently played on this device, so the next person doesn't see your
          games.
        </p>
        <div className="flex flex-wrap gap-2.5">
          <Button variant="outline" onClick={() => void signOut()}>
            <Icon name="signOut" size={20} />
            Sign out
          </Button>
          <Button variant="outline" onClick={() => void signOutEverywhere()}>
            <Icon name="devices" size={20} />
            Sign out everywhere
          </Button>
        </div>
      </Card>
      {friendRooms ? <BlockedPlayers /> : null}
      <Card>
        <h2 className="text-display-sm">Delete account</h2>
        <p className="text-soft">
          Erases your email, Favorites, Recently played, Ratings and Friends at once.
        </p>
        <div>
          <Button variant="outline" onClick={() => setConfirming(true)}>
            <Icon name="trash" size={20} />
            Delete account…
          </Button>
        </div>
      </Card>
      {failure && !confirming ? (
        <p role="alert" className="text-sm font-bold">
          {failure}
        </p>
      ) : null}
      {confirming ? (
        <Sheet
          role="alertdialog"
          titleId={confirmTitleId}
          title="Delete your account?"
          onClose={() => setConfirming(false)}
        >
          <div className="mt-3 grid gap-3">
            <p>This erases at once:</p>
            <ul className="list-disc pl-5">
              <li>Your email address</li>
              <li>Your Favorites and Recently played</li>
              <li>Your Ratings</li>
              {friendRooms ? <li>Your chat name, chat messages and blocks</li> : null}
              <li>Every sign-in, on every device</li>
            </ul>
            <p className="text-sm text-soft">
              Challenge links you sent keep working, without your name. This can't be undone.
            </p>
            {failure ? (
              <p role="alert" className="text-sm font-bold">
                {failure}
              </p>
            ) : null}
            <div className="flex flex-wrap gap-2.5">
              <Button variant="outline" onClick={closeSheet}>
                Keep my account
              </Button>
              <Button variant="outline" onClick={() => void deleteAccount()}>
                Delete my account
              </Button>
            </div>
          </div>
        </Sheet>
      ) : null}
    </div>
  );
}
