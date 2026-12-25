'use client';

import type { Me } from '@wgp/api-contract';
import { ApiError } from '@wgp/api-contract/api-error';
import { useRouter } from 'next/navigation';
import { useEffect, useId, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import {
  avatarLetter,
  forgetSignedIn,
  libraryCountLine,
  rememberSignedIn,
} from '../../lib/account';
import { browserApi } from '../../lib/browser-api';
import { deviceStorage } from '../../lib/device-list';
import { friendsPath } from '../../lib/friend-path';
import { refreshLibrary } from '../../lib/library-mirror';
import { useSignedIn } from '../../lib/use-signed-in';
import { Button } from '../ui/button';
import { Card } from '../ui/card';
import { Icon } from '../ui/icon';
import { BlockedPlayers } from './blocked-players';
import { failureMessage } from './email-link-form';

type State =
  | { name: 'loading' }
  | ({ name: 'signed-in' } & Me)
  | { name: 'guest' }
  | { name: 'deleted' }
  | { name: 'failed'; message: string };

function forgetWhenSignedOut(error: unknown): boolean {
  if (!(error instanceof ApiError && error.code === 'NOT_SIGNED_IN')) return false;
  forgetSignedIn(deviceStorage());
  return true;
}

const unlessDeleted =
  (next: State) =>
  (current: State): State =>
    current.name === 'deleted' ? current : next;

export function AccountPanel({ friendRooms }: { friendRooms: boolean }) {
  const router = useRouter();
  const signedIn = useSignedIn();
  const [state, setState] = useState<State>({ name: 'loading' });
  const [failure, setFailure] = useState<string>();
  const [confirming, setConfirming] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const confirmTitleId = useId();
  const deleteLink = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const controller = new AbortController();
    browserApi(controller.signal)
      .then((api) => api.getMe())
      .then((me) => {
        rememberSignedIn(deviceStorage(), me.email);
        setState(unlessDeleted({ name: 'signed-in', ...me }));
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        if (forgetWhenSignedOut(error)) return setState(unlessDeleted({ name: 'guest' }));
        setState(unlessDeleted({ name: 'failed', message: failureMessage(error) }));
      });
    return () => controller.abort();
  }, [signedIn]);

  const showLaterAccount = (me: Me) => {
    setLeaving(false);
    rememberSignedIn(deviceStorage(), me.email);
    setConfirming(false);
    setState({ name: 'signed-in', ...me });
    setFailure(
      'You logged in as someone else in another tab. Check the account above, then try again.',
    );
  };
  const showFailure = (error: unknown) => {
    setLeaving(false);
    if (forgetWhenSignedOut(error)) return setState({ name: 'guest' });
    setFailure(failureMessage(error));
  };
  const leave = async (end: () => Promise<void>, then: () => void) => {
    setFailure(undefined);
    setLeaving(true);
    try {
      await end();
      forgetSignedIn(deviceStorage());
      then();
    } catch (error) {
      if (!(error instanceof ApiError && error.code === 'ACCOUNT_CHANGED')) {
        return showFailure(error);
      }
      await browserApi()
        .then((api) => api.getMe())
        .then(showLaterAccount, showFailure);
    }
  };
  const keepAccount = () => {
    flushSync(() => setConfirming(false));
    deleteLink.current?.focus();
  };
  const goHome = () => router.replace('/');
  const signOut = () => leave(() => browserApi().then((api) => api.signOut()), goHome);
  const signOutEverywhere = async () => {
    if (state.name !== 'signed-in') return;
    setFailure(undefined);
    setLeaving(true);
    let current: Me;
    try {
      current = await (await browserApi()).getMe();
    } catch (error) {
      return showFailure(error);
    }
    if (current.id !== state.id) return showLaterAccount(current);
    await leave(() => browserApi().then((api) => api.signOutEverywhere()), goHome);
  };
  const deleteAccount = async () => {
    if (state.name !== 'signed-in') return;
    const { id } = state;
    await leave(
      () => browserApi().then((api) => api.deleteAccount(id)),
      () => setState({ name: 'deleted' }),
    );
  };

  if (state.name === 'loading') {
    return (
      <div aria-busy="true" className="h-24 rounded-lg bg-skeleton motion-safe:animate-skeleton" />
    );
  }
  if (state.name === 'guest') {
    return (
      <Card>
        <p>You're not logged in on this device. Tap "Log in" at the top to log in.</p>
      </Card>
    );
  }
  if (state.name === 'deleted') {
    return (
      <Card>
        <h2 className="text-display-lg">Your account is deleted</h2>
        <p>
          Everything listed is erased and you're logged out on every device. The games are all still
          here.
        </p>
        <div>
          <Button variant="sun-flat" href="/">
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
    <div className="grid items-start gap-4 md:grid-cols-[1fr_1.3fr]">
      <LibraryCard key={state.email} email={state.email} />
      <div className="grid gap-3.5">
        {confirming ? (
          <Card className="border-tomato!">
            <div role="group" aria-labelledby={confirmTitleId} className="grid gap-3">
              <h2
                id={confirmTitleId}
                tabIndex={-1}
                ref={(heading) => heading?.focus()}
                className="text-display-md"
              >
                Delete your account?
              </h2>
              <p>This erases at once:</p>
              <ul className="list-disc pl-5">
                <li>Your email address</li>
                <li>Your Favorites and Recently played</li>
                <li>Your Ratings</li>
                {friendRooms ? <li>Your Friends, chat name, chat messages and blocks</li> : null}
                <li>Every login, on every device</li>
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
                <Button variant="outline" onClick={keepAccount}>
                  Keep my account
                </Button>
                <Button variant="outline" onClick={() => void deleteAccount()} disabled={leaving}>
                  Delete my account
                </Button>
              </div>
            </div>
          </Card>
        ) : (
          <>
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
              <div className="flex flex-wrap gap-2.5">
                <Button variant="outline" onClick={() => void signOut()} disabled={leaving}>
                  <Icon name="signOut" size={20} />
                  Log out
                </Button>
                <Button
                  variant="outline"
                  onClick={() => void signOutEverywhere()}
                  disabled={leaving}
                >
                  <Icon name="devices" size={20} />
                  Log out everywhere
                </Button>
              </div>
              <p className="text-sm text-soft">
                Logging out clears Recently played on this device, so the next person doesn't see
                your games.
              </p>
            </Card>
            {friendRooms ? <BlockedPlayers /> : null}
            <Card className="py-2!">
              <div>
                <Button
                  ref={deleteLink}
                  variant="text"
                  onClick={() => {
                    setFailure(undefined);
                    setConfirming(true);
                  }}
                >
                  Delete my account
                </Button>
              </div>
            </Card>
            {failure ? (
              <p role="alert" className="text-sm font-bold">
                {failure}
              </p>
            ) : null}
          </>
        )}
      </div>
    </div>
  );
}

type Counts = { favorites: number; recentlyPlayed: number } | 'loading' | 'failed';

function LibraryCard({ email }: { email: string | null }) {
  const [counts, setCounts] = useState<Counts>('loading');

  useEffect(() => {
    const controller = new AbortController();
    refreshLibrary(controller.signal).then(
      ({ favorites, recentlyPlayed }) =>
        setCounts({ favorites: favorites.length, recentlyPlayed: recentlyPlayed.length }),
      () => !controller.signal.aborted && setCounts('failed'),
    );
    return () => controller.abort();
  }, []);

  return (
    <section aria-label="Your Library" className="grid gap-3 rounded-xl p-5 sun-surface md:p-7">
      <span
        aria-hidden="true"
        className="grid size-16 place-items-center rounded-full border-line border-on-brand font-display text-display-md"
      >
        {avatarLetter(email)}
      </span>
      <p className="font-extrabold break-all">{email}</p>
      {counts === 'loading' ? (
        <span
          aria-hidden="true"
          className="h-6 w-56 rounded-sm bg-on-brand/15 motion-safe:animate-skeleton"
        />
      ) : null}
      {typeof counts === 'object' ? <p>{libraryCountLine(counts)}</p> : null}
      <div>
        <Button variant="ink" href="/library">
          <Icon name="library" size={20} />
          Open your Library
        </Button>
      </div>
    </section>
  );
}
