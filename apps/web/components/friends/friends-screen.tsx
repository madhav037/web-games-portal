'use client';

import { ApiError } from '@wgp/api-contract/api-error';
import type { CreatedFriendLink, Friend } from '@wgp/api-contract/friends';
import { useCallback, useEffect, useState } from 'react';
import { forgetSignedIn } from '../../lib/account';
import { deviceStorage } from '../../lib/device-list';
import { friendsPath } from '../../lib/friend-path';
import { friendsApi } from '../../lib/friends-api';
import { copyLink, shareOrCopy, type ShareState } from '../../lib/share-link';
import { siteName } from '../../lib/site';
import { useSignedIn } from '../../lib/use-signed-in';
import { Button } from '../ui/button';
import { Card } from '../ui/card';
import { Icon } from '../ui/icon';
import { Sheet } from '../ui/sheet';
import { ChatNameSheet } from './chat-name-sheet';
import { FriendRow } from './friend-row';
import { friendsMarker } from './friends-marker';
import { FriendsSignIn } from './friends-sign-in';
import { untilDate } from './until-date';

type View =
  | { name: 'loading' }
  | { name: 'guest' }
  | { name: 'failed' }
  | { name: 'list'; friends: Friend[]; links: CreatedFriendLink[] };

type Opened = { name: 'chat-name' } | { name: 'link'; url: string; shared: ShareState } | null;

const isNotSignedIn = (error: unknown) =>
  error instanceof ApiError && error.code === 'NOT_SIGNED_IN';

const isRateLimited = (error: unknown) =>
  error instanceof ApiError && error.code === 'RATE_LIMITED';

export function FriendsScreen() {
  const signedIn = useSignedIn();
  const [view, setView] = useState<View>({ name: 'loading' });
  const [opened, setOpened] = useState<Opened>(null);
  const [making, setMaking] = useState(false);
  const [failure, setFailure] = useState<string>();
  const [busy, setBusy] = useState(false);

  const toGuest = useCallback(() => {
    forgetSignedIn(deviceStorage());
    setView({ name: 'guest' });
  }, []);

  useEffect(() => {
    if (!signedIn) return setView({ name: 'guest' });
    const controller = new AbortController();
    const api = friendsApi(controller.signal);
    Promise.all([api.listFriends(), api.listOpenFriendLinks()])
      .then(([{ friends }, links]) => setView({ name: 'list', friends, links }))
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        if (isNotSignedIn(error)) return toGuest();
        setView({ name: 'failed' });
      });
    return () => controller.abort();
  }, [signedIn, toGuest]);

  const makeLink = async () => {
    setMaking(true);
    setFailure(undefined);
    try {
      const link = await friendsApi().createFriendLink();
      const { url } = link;
      setView((current) =>
        current.name === 'list' ? { ...current, links: [link, ...current.links] } : current,
      );
      const shared = await shareOrCopy({
        title: `${siteName} friend link`,
        text: `Be my friend on ${siteName}`,
        url,
      });
      setOpened({ name: 'link', url, shared });
    } catch (error) {
      if (error instanceof ApiError && error.code === 'CHAT_NAME_REQUIRED') {
        setOpened({ name: 'chat-name' });
      } else if (isNotSignedIn(error)) {
        toGuest();
      } else if (isRateLimited(error)) {
        setFailure("Slow down: that's 20 friend links today. Try again tomorrow.");
      } else {
        setFailure("Couldn't make a link, try again.");
      }
    } finally {
      setMaking(false);
    }
  };

  const act = async (action: () => Promise<void>, failed: string) => {
    setBusy(true);
    setFailure(undefined);
    try {
      await action();
    } catch (error) {
      if (isNotSignedIn(error)) toGuest();
      else setFailure(isRateLimited(error) ? 'Slow down: try again in a while.' : failed);
    } finally {
      setBusy(false);
    }
  };

  const updateList = (change: (list: Extract<View, { name: 'list' }>) => Partial<typeof list>) =>
    setView((current) => (current.name === 'list' ? { ...current, ...change(current) } : current));

  const remove = (friend: Friend) =>
    act(async () => {
      await friendsApi().removeFriend(friend.friendId);
      updateList(({ friends }) => ({
        friends: friends.filter(({ friendId }) => friendId !== friend.friendId),
      }));
    }, `Couldn't remove ${friend.chatName}, try again.`);

  const cancel = (code: string) =>
    act(async () => {
      await friendsApi().cancelFriendLink(code);
      updateList(({ links }) => ({ links: links.filter((link) => link.code !== code) }));
    }, "Couldn't cancel the link, try again.");

  return (
    <div data-friends={friendsMarker} className="grid gap-3.5">
      {view.name === 'list' ? (
        <div className="flex flex-wrap items-center gap-3">
          <Button variant="ink" onClick={() => void makeLink()} disabled={making}>
            <Icon name="friends" size={20} />
            Add a friend
          </Button>
          {failure ? (
            <p role="alert" className="text-sm font-bold">
              {failure}
            </p>
          ) : null}
        </div>
      ) : null}
      <FriendsBody
        view={view}
        busy={busy}
        onAdd={() => void makeLink()}
        onRemove={(friend) => void remove(friend)}
      />
      {view.name === 'list' && view.links.length > 0 ? (
        <OpenLinks links={view.links} busy={busy} onCancel={(code) => void cancel(code)} />
      ) : null}
      {opened?.name === 'chat-name' ? (
        <ChatNameSheet
          hint="Friends see this name, never your email. You can change it later."
          submitLabel="Save and make link"
          onClose={() => setOpened(null)}
          onSaved={() => {
            setOpened(null);
            void makeLink();
          }}
        />
      ) : null}
      {opened?.name === 'link' ? (
        <LinkSheet url={opened.url} shared={opened.shared} onClose={() => setOpened(null)} />
      ) : null}
    </div>
  );
}

function FriendsBody({
  view,
  busy,
  onAdd,
  onRemove,
}: {
  view: View;
  busy: boolean;
  onAdd: () => void;
  onRemove: (friend: Friend) => void;
}) {
  if (view.name === 'loading') {
    return (
      <div aria-busy="true" className="h-24 rounded-lg bg-skeleton motion-safe:animate-skeleton" />
    );
  }
  if (view.name === 'failed') {
    return (
      <Card>
        <p role="alert">Couldn&apos;t load your friends. Reload the page to try again.</p>
      </Card>
    );
  }
  if (view.name === 'guest') {
    return (
      <Card className="justify-items-center text-center">
        <h2 className="text-display-sm">Sign in to see your friends</h2>
        <p className="text-soft">
          Friends are for signed-in players. They see your chat name, never your email.
        </p>
        <FriendsSignIn returnTo={friendsPath} />
      </Card>
    );
  }
  if (view.friends.length === 0) {
    return (
      <Card className="justify-items-center text-center">
        <h2 className="text-display-sm">No friends here yet</h2>
        <p className="text-soft">
          Send a friend link to someone you play with. Only the person you send it to can use it,
          and nobody can find you by searching.
        </p>
        <Button variant="outline" onClick={onAdd}>
          <Icon name="friends" size={20} />
          Add a friend
        </Button>
      </Card>
    );
  }
  return (
    <Card>
      <ul aria-label="Your friends" className="grid gap-3">
        {view.friends.map((friend) => (
          <FriendRow
            key={friend.friendId}
            friend={friend}
            busy={busy}
            onRemove={() => onRemove(friend)}
          />
        ))}
      </ul>
    </Card>
  );
}

function OpenLinks({
  links,
  busy,
  onCancel,
}: {
  links: CreatedFriendLink[];
  busy: boolean;
  onCancel: (code: string) => void;
}) {
  return (
    <Card>
      <h2 id="open-links-title" className="text-display-sm">
        Links waiting to be opened
      </h2>
      <p className="text-sm text-soft">
        Cancel one you sent to the wrong chat; it stops working at once.
      </p>
      <ul aria-labelledby="open-links-title" className="grid gap-2">
        {links.map(({ code, url, expiresAt }) => (
          <li key={code} className="flex items-center gap-3">
            <span className="grid min-w-0 flex-1">
              <span className="truncate font-bold">{url.replace(/^https?:\/\//, '')}</span>
              <span className="text-sm text-soft">
                Works until {untilDate.format(new Date(expiresAt))}
              </span>
            </span>
            <Button variant="outline" size="sm" disabled={busy} onClick={() => onCancel(code)}>
              Cancel
              <span className="sr-only"> link {code}</span>
            </Button>
          </li>
        ))}
      </ul>
    </Card>
  );
}

function LinkSheet({
  url,
  shared,
  onClose,
}: {
  url: string;
  shared: ShareState;
  onClose: () => void;
}) {
  const [copied, setCopied] = useState(shared);
  const canShare = typeof navigator.share === 'function';
  return (
    <Sheet titleId="friend-link-title" title="Your friend link" onClose={onClose}>
      <div className="mt-2 grid gap-3.5">
        <div className="flex items-center gap-2 rounded-md border-line border-ink bg-panel p-1.5 pl-3.5">
          <span className="min-w-0 flex-1 truncate font-bold">{url}</span>
          {canShare ? (
            <Button
              variant="ink"
              size="sm"
              onClick={() => void navigator.share({ url }).catch(() => undefined)}
            >
              <Icon name="share" size={18} />
              Share
            </Button>
          ) : null}
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <Button variant="outline" size="sm" onClick={() => void copyLink(url).then(setCopied)}>
            <Icon name={copied === 'copied' ? 'check' : 'share'} size={18} />
            Copy link
          </Button>
          <span role="status" className="text-sm font-bold">
            {copied === 'copied' ? 'Link copied' : copied === 'failed' ? "Couldn't copy" : ''}
          </span>
        </div>
        <p className="text-sm text-soft">
          Send it to one friend. It works once and stops after 7 days. Anyone who opens it sees your
          chat name, so send it only to someone you know.
        </p>
      </div>
    </Sheet>
  );
}
