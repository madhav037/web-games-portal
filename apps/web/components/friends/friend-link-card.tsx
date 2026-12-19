'use client';

import { ApiError } from '@wgp/api-contract/api-error';
import type { FriendLink } from '@wgp/api-contract/friends';
import { type ReactNode, useCallback, useEffect, useState } from 'react';
import { forgetSignedIn } from '../../lib/account';
import { deviceStorage } from '../../lib/device-list';
import { friendLinkPath, friendsPath } from '../../lib/friend-path';
import { friendsApi } from '../../lib/friends-api';
import { useSignedIn } from '../../lib/use-signed-in';
import { Button } from '../ui/button';
import { Card } from '../ui/card';
import { Icon } from '../ui/icon';
import { ChatNameSheet } from './chat-name-sheet';
import { FriendDisc } from './friend-disc';
import { friendsMarker } from './friends-marker';
import { FriendsSignIn } from './friends-sign-in';

type View =
  | { name: 'loading' }
  | { name: 'guest' }
  | { name: 'gone' }
  | { name: 'failed' }
  | { name: 'request'; link: FriendLink }
  | { name: 'accepted'; chatName: string };

const untilDate = new Intl.DateTimeFormat('en-GB', {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
});

const errorCode = (error: unknown) => (error instanceof ApiError ? error.code : undefined);

const backToGames = (
  <Button variant="outline" href="/">
    Back to games
  </Button>
);

const openFriends = (
  <Button variant="ink" href={friendsPath}>
    <Icon name="friends" size={20} />
    Open Friends
  </Button>
);

export function FriendLinkCard({ code }: { code: string }) {
  const signedIn = useSignedIn();
  const [view, setView] = useState<View>({ name: 'loading' });
  const [naming, setNaming] = useState(false);
  const [accepting, setAccepting] = useState(false);

  const fail = useCallback((error: unknown) => {
    const answer = errorCode(error);
    if (answer === 'NOT_SIGNED_IN') {
      forgetSignedIn(deviceStorage());
      return setView({ name: 'guest' });
    }
    setView(answer === 'FRIEND_LINK_NOT_FOUND' ? { name: 'gone' } : { name: 'failed' });
  }, []);

  useEffect(() => {
    if (!signedIn) return setView({ name: 'guest' });
    const controller = new AbortController();
    friendsApi(controller.signal)
      .getFriendLink(code)
      .then((link) => setView({ name: 'request', link }))
      .catch((error: unknown) => {
        if (!controller.signal.aborted) fail(error);
      });
    return () => controller.abort();
  }, [signedIn, code, fail]);

  const accept = async () => {
    setAccepting(true);
    try {
      const { chatName } = await friendsApi().acceptFriendLink(code);
      setView({ name: 'accepted', chatName });
    } catch (error) {
      if (errorCode(error) === 'CHAT_NAME_REQUIRED') setNaming(true);
      else fail(error);
    } finally {
      setAccepting(false);
    }
  };

  return (
    <div data-friends={friendsMarker}>
      <LinkView view={view} code={code} accepting={accepting} onAccept={() => void accept()} />
      {naming && view.name === 'request' ? (
        <ChatNameSheet
          hint={`${view.link.fromChatName} will see this name, never your email. You can change it later.`}
          submitLabel="Save and accept"
          onClose={() => setNaming(false)}
          onSaved={() => {
            setNaming(false);
            void accept();
          }}
        />
      ) : null}
    </div>
  );
}

function LinkView({
  view,
  code,
  accepting,
  onAccept,
}: {
  view: View;
  code: string;
  accepting: boolean;
  onAccept: () => void;
}) {
  if (view.name === 'loading') {
    return (
      <div aria-busy="true" className="h-48 rounded-lg bg-skeleton motion-safe:animate-skeleton" />
    );
  }
  if (view.name === 'guest') {
    return (
      <Answer title="A friend sent you a friend link">
        <p className="text-soft">
          Sign in to see who it&apos;s from and answer. Friends are for signed-in players; you come
          straight back here.
        </p>
        <FriendsSignIn returnTo={friendLinkPath(code)}>{backToGames}</FriendsSignIn>
      </Answer>
    );
  }
  if (view.name === 'gone') {
    return (
      <Answer title="This link no longer works">
        <p className="text-soft">
          Friend links work once and stop after 7 days. Ask your friend for a new one, or send them
          yours.
        </p>
        <Actions>
          <Button variant="ink" href={friendsPath}>
            <Icon name="friends" size={20} />
            Add a friend
          </Button>
          {backToGames}
        </Actions>
      </Answer>
    );
  }
  if (view.name === 'failed') {
    return (
      <Answer title="Couldn't open this link">
        <p role="alert" className="text-soft">
          Reload the page to try again.
        </p>
        <Actions>{backToGames}</Actions>
      </Answer>
    );
  }
  if (view.name === 'accepted') {
    return (
      <Answer title={`You and ${view.chatName} are friends`} chatName={view.chatName}>
        <p className="text-soft">
          {view.chatName} is on your Friends screen now, and you&apos;re on {view.chatName}&apos;s.
        </p>
        <Actions>
          {openFriends}
          {backToGames}
        </Actions>
      </Answer>
    );
  }
  const { fromChatName, own, alreadyFriends, expiresAt } = view.link;
  if (own) {
    return (
      <Answer title="This is your link">
        <p className="text-soft">
          Send it to one friend. It works once, until {untilDate.format(new Date(expiresAt))}.
        </p>
        <Actions>{openFriends}</Actions>
      </Answer>
    );
  }
  if (alreadyFriends) {
    return (
      <Answer title={`You're already friends with ${fromChatName}`} chatName={fromChatName}>
        <p className="text-soft">Nothing to do here. {fromChatName} is on your Friends screen.</p>
        <Actions>{openFriends}</Actions>
      </Answer>
    );
  }
  return (
    <Answer title={`${fromChatName} wants to be friends`} chatName={fromChatName}>
      <p className="text-soft">
        Friends see each other&apos;s chat name, never an email. Either of you can remove the other.
      </p>
      <Actions>
        <Button variant="ink" onClick={onAccept} disabled={accepting}>
          <Icon name="check" size={20} />
          Accept
        </Button>
        <Button variant="outline" href="/">
          Not now
        </Button>
      </Actions>
    </Answer>
  );
}

function Answer({
  title,
  chatName,
  children,
}: {
  title: string;
  chatName?: string;
  children: ReactNode;
}) {
  return (
    <Card className="justify-items-center text-center">
      {chatName ? <FriendDisc chatName={chatName} large /> : null}
      <h1 className="text-display-xl">{title}</h1>
      {children}
    </Card>
  );
}

function Actions({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap justify-center gap-2.5">{children}</div>;
}
