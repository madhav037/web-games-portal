'use client';

import { ApiError } from '@wgp/api-contract/api-error';
import type { FriendLink } from '@wgp/api-contract/friends';
import type { ChatAccess } from '@wgp/api-contract/rooms';
import { type ReactNode, useCallback, useEffect, useState } from 'react';
import { forgetSignedIn } from '../../lib/account';
import { suspendedAccess } from '../../lib/chat-access';
import { deviceStorage } from '../../lib/device-list';
import { friendLinkPath, friendsPath } from '../../lib/friend-path';
import { friendsApi } from '../../lib/friends-api';
import { useSignedIn } from '../../lib/use-signed-in';
import { ChatAccessNotice, chatAccessTitle } from '../rooms/chat-access-notice';
import { Button } from '../ui/button';
import { Card } from '../ui/card';
import { Icon } from '../ui/icon';
import { ChatNameSheet } from './chat-name-sheet';
import { FriendDisc } from './friend-disc';
import { friendsMarker } from './friends-marker';
import { FriendsSignIn } from './friends-sign-in';
import { untilDate } from './until-date';

type View =
  | { name: 'loading' }
  | { name: 'guest' }
  | { name: 'gone' }
  | { name: 'failed' }
  | { name: 'slow' }
  | { name: 'request'; link: FriendLink }
  | { name: 'limit'; link: FriendLink }
  | { name: 'suspended'; access: ChatAccess }
  | { name: 'accepted'; chatName: string }
  | { name: 'declined'; chatName: string };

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
  const [busy, setBusy] = useState(false);

  const fail = useCallback((error: unknown) => {
    const answer = errorCode(error);
    if (answer === 'NOT_SIGNED_IN') {
      forgetSignedIn(deviceStorage());
      return setView({ name: 'guest' });
    }
    if (answer === 'FRIEND_LINK_NOT_FOUND') return setView({ name: 'gone' });
    setView(answer === 'RATE_LIMITED' ? { name: 'slow' } : { name: 'failed' });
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

  const answer = async (send: () => Promise<View>, link: FriendLink) => {
    setBusy(true);
    try {
      setView(await send());
    } catch (error) {
      const code = errorCode(error);
      const access = suspendedAccess(error);
      if (access) setView({ name: 'suspended', access });
      else if (code === 'CHAT_NAME_REQUIRED') setNaming(true);
      else if (code === 'FRIEND_LIMIT_REACHED') setView({ name: 'limit', link });
      else fail(error);
    } finally {
      setBusy(false);
    }
  };

  const accept = (link: FriendLink) =>
    answer(async () => {
      const { chatName } = await friendsApi().acceptFriendLink(code);
      return { name: 'accepted', chatName };
    }, link);

  const decline = (link: FriendLink, block: boolean) =>
    answer(async () => {
      await friendsApi().declineFriendLink(code, block);
      return { name: 'declined', chatName: link.fromChatName };
    }, link);

  return (
    <div data-friends={friendsMarker}>
      <LinkView
        view={view}
        code={code}
        busy={busy}
        onAccept={(link) => void accept(link)}
        onDecline={(link, block) => void decline(link, block)}
      />
      {naming && view.name === 'request' ? (
        <ChatNameSheet
          hint={`${view.link.fromChatName} will see this name, never your email. You can change it later.`}
          submitLabel="Save and accept"
          onClose={() => setNaming(false)}
          onSaved={() => {
            setNaming(false);
            void accept(view.link);
          }}
        />
      ) : null}
    </div>
  );
}

function LinkView({
  view,
  code,
  busy,
  onAccept,
  onDecline,
}: {
  view: View;
  code: string;
  busy: boolean;
  onAccept: (link: FriendLink) => void;
  onDecline: (link: FriendLink, block: boolean) => void;
}) {
  if (view.name === 'loading') {
    return (
      <div aria-busy="true" className="h-48 rounded-xl bg-skeleton motion-safe:animate-skeleton" />
    );
  }
  if (view.name === 'guest') {
    return (
      <Answer title="A friend sent you a friend link">
        <p className="text-soft">
          Log in to see who it&apos;s from and answer. Friends are for logged-in players; you come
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
  if (view.name === 'slow') {
    return (
      <Answer title="Slow down">
        <p role="alert" className="text-soft">
          That&apos;s a lot of friend links in a short time. Wait a while, then open this link
          again.
        </p>
        <Actions>{backToGames}</Actions>
      </Answer>
    );
  }
  if (view.name === 'suspended') {
    return (
      <Answer title={chatAccessTitle(view.access)}>
        <p className="text-soft">
          You can&apos;t accept friend links while chat is off. Your friends list still works.
        </p>
        <ChatAccessNotice access={view.access} />
        <Actions>{backToGames}</Actions>
      </Answer>
    );
  }
  if (view.name === 'declined') {
    return (
      <Answer title="Declined">
        <p className="text-soft">
          This link doesn&apos;t work any more. {view.chatName} isn&apos;t told.
        </p>
        <Actions>{backToGames}</Actions>
      </Answer>
    );
  }
  if (view.name === 'limit') {
    const { fromChatName, expiresAt } = view.link;
    return (
      <Answer title="Friends list full" chatName={fromChatName} aside={whatFriendsMean}>
        <p className="text-soft">
          You or {fromChatName} already have 200 friends, the most an account can have. Remove
          someone on your Friends screen, then open this link again. It works until{' '}
          {untilDate.format(new Date(expiresAt))}.
        </p>
        <Actions>
          {openFriends}
          <Button variant="outline" onClick={() => onDecline(view.link, false)} disabled={busy}>
            Decline
          </Button>
        </Actions>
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
          Send it to one friend. It works once, until {untilDate.format(new Date(expiresAt))}. You
          can cancel it on your Friends screen.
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
    <Answer
      title={`${fromChatName} wants to be friends`}
      chatName={fromChatName}
      aside={whatFriendsMean}
    >
      <Actions>
        <Button variant="ink" onClick={() => onAccept(view.link)} disabled={busy}>
          <Icon name="check" size={20} />
          Accept
        </Button>
        <Button variant="outline" onClick={() => onDecline(view.link, false)} disabled={busy}>
          Decline
        </Button>
        <Button variant="outline" onClick={() => onDecline(view.link, true)} disabled={busy}>
          Decline and block
        </Button>
      </Actions>
    </Answer>
  );
}

function Answer({
  title,
  chatName,
  aside,
  children,
}: {
  title: string;
  chatName?: string;
  aside?: ReactNode;
  children: ReactNode;
}) {
  return (
    <>
      <section className="-mx-4 mb-5 grid grid-cols-1 justify-items-start gap-2 px-4 py-7 sun-surface md:mx-0 md:mb-6 md:rounded-xl md:border-heavy md:border-on-brand md:p-10">
        {chatName ? <FriendDisc chatName={chatName} large /> : null}
        <h1 className="max-w-full text-display-2xl wrap-anywhere">{title}</h1>
      </section>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_22.5rem] lg:items-start">
        <div className="grid min-w-0 content-start gap-3.5 wrap-anywhere">{children}</div>
        {aside}
      </div>
    </>
  );
}

const friendsMean = [
  { icon: 'friends', line: 'You both see each other’s chat name, never an email.' },
  {
    icon: 'play',
    line: 'Each of you can show the other what you’re playing. It starts off; one switch on your Friends screen turns yours on.',
  },
  { icon: 'heart', line: 'You can invite each other into a friend room.' },
  { icon: 'unfriend', line: 'Either of you can remove the other at any time.' },
] as const;

const whatFriendsMean = (
  <Card>
    <h2 className="text-display-sm">What being friends means</h2>
    <ul className="grid gap-2">
      {friendsMean.map(({ icon, line }) => (
        <li key={icon} className="flex items-start gap-2.5">
          <Icon name={icon} size={20} className="mt-0.5 flex-none" />
          <span className="text-soft">{line}</span>
        </li>
      ))}
    </ul>
  </Card>
);

function Actions({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap gap-2.5">{children}</div>;
}
