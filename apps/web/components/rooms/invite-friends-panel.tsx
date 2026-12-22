'use client';

import { ApiError } from '@wgp/api-contract/api-error';
import type { Friend } from '@wgp/api-contract/friends';
import { useEffect, useState } from 'react';
import { chatOffLine, suspendedAccess } from '../../lib/chat-access';
import { friendsPath } from '../../lib/friend-path';
import { shownPresence } from '../../lib/friend-presence';
import { friendsApi } from '../../lib/friends-api';
import { FriendDisc } from '../friends/friend-disc';
import { PresenceLine } from '../friends/presence-line';
import { Button } from '../ui/button';
import { Icon } from '../ui/icon';

type Loaded = { name: 'loading' } | { name: 'failed' } | { name: 'list'; friends: Friend[] };

const allFriendsLink = (
  <a href={friendsPath} className="font-bold text-ink underline">
    All friends
  </a>
);

export function FriendsPanel({ code, memberIds }: { code: string; memberIds: string[] }) {
  const [loaded, setLoaded] = useState<Loaded>({ name: 'loading' });
  const [invited, setInvited] = useState<ReadonlySet<string>>(new Set());
  const [sending, setSending] = useState<string>();
  const [failure, setFailure] = useState<string>();
  const [lastInvited, setLastInvited] = useState<string>();

  useEffect(() => {
    const controller = new AbortController();
    friendsApi(controller.signal)
      .listFriends()
      .then(({ friends }) => setLoaded({ name: 'list', friends }))
      .catch(() => {
        if (!controller.signal.aborted) setLoaded({ name: 'failed' });
      });
    return () => controller.abort();
  }, []);

  const invite = async ({ friendId, chatName }: Friend) => {
    setSending(friendId);
    setFailure(undefined);
    try {
      await friendsApi().inviteFriend(code, friendId);
      setInvited((sent) => new Set(sent).add(friendId));
      setLastInvited(chatName);
    } catch (error) {
      const suspended = suspendedAccess(error);
      setFailure(
        suspended
          ? chatOffLine(suspended, 'invite friends')
          : error instanceof ApiError && error.code === 'RATE_LIMITED'
            ? 'Slow down: try again in a while.'
            : `Couldn't invite ${chatName}, try again.`,
      );
    } finally {
      setSending(undefined);
    }
  };

  if (loaded.name === 'loading') {
    return (
      <div
        aria-busy="true"
        className="mt-3 h-24 rounded-lg bg-skeleton motion-safe:animate-skeleton"
      />
    );
  }
  if (loaded.name === 'failed') {
    return (
      <p role="alert" className="mt-3">
        Couldn&apos;t load your friends. Close this and try again.
      </p>
    );
  }
  if (loaded.friends.length === 0) {
    return (
      <p className="mt-3 text-soft">
        Friends you add show here, so you can invite them without a link.{' '}
        <a href={friendsPath} className="font-bold text-ink underline">
          Add a friend
        </a>
      </p>
    );
  }

  const now = Date.now();
  const members = new Set(memberIds);
  return (
    <div className="mt-3 grid grid-cols-1 gap-3.5">
      <ul aria-label="Your friends" className="grid grid-cols-1 gap-2.5">
        {loaded.friends.map((friend) => (
          <li key={friend.friendId} className="flex items-center gap-3">
            <FriendDisc chatName={friend.chatName} />
            <span className="grid min-w-0 flex-1 gap-0.5">
              <span className="font-extrabold wrap-anywhere">{friend.chatName}</span>
              {members.has(friend.friendId) ? null : (
                <PresenceLine presence={shownPresence(friend.presence, now)} />
              )}
            </span>
            {members.has(friend.friendId) ? (
              <span className="rounded-sm bg-skeleton px-1.5 text-xs font-extrabold">
                In this room
              </span>
            ) : invited.has(friend.friendId) ? (
              <span className="inline-flex min-h-11 items-center gap-1 text-sm font-extrabold">
                <span className="text-safe">
                  <Icon name="check" size={18} />
                </span>
                Invited<span className="sr-only"> {friend.chatName}</span>
              </span>
            ) : (
              <Button
                variant="outline"
                size="sm"
                disabled={sending !== undefined}
                onClick={() => void invite(friend)}
              >
                Invite<span className="sr-only"> {friend.chatName}</span>
              </Button>
            )}
          </li>
        ))}
      </ul>
      <p role="status" className="sr-only">
        {lastInvited ? `Invited ${lastInvited}` : ''}
      </p>
      {failure ? (
        <p role="alert" className="text-sm font-bold">
          {failure}
        </p>
      ) : null}
      <p className="text-sm text-soft">
        Your invite shows on their Friends screen, or in the room they&apos;re in, for 10 minutes.
        Nobody gets a notification. {allFriendsLink}
      </p>
    </div>
  );
}
