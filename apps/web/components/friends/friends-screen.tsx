'use client';

import { ApiError } from '@wgp/api-contract/api-error';
import type { CreatedFriendLink, Friend } from '@wgp/api-contract/friends';
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { forgetSignedIn } from '../../lib/account';
import { chatOffLine, suspendedAccess } from '../../lib/chat-access';
import { deviceStorage } from '../../lib/device-list';
import { friendsPath } from '../../lib/friend-path';
import {
  announcementFor,
  applyUserEvent,
  nextExpiry,
  presenceGroups,
  shownPresence,
  type UserEvent,
} from '../../lib/friend-presence';
import { freshAnswers } from '../../lib/fresh-answers';
import { friendsApi } from '../../lib/friends-api';
import { openRealtimeSocket } from '../../lib/realtime-socket';
import { roomChatApi } from '../../lib/room-chat-api';
import { useRenewedPresence } from '../../lib/use-renewed-presence';
import { useRoomInvites } from '../../lib/use-room-invites';
import { copyLink, shareOrCopy, type ShareState } from '../../lib/share-link';
import { siteName } from '../../lib/site';
import { useSignedIn } from '../../lib/use-signed-in';
import { Button } from '../ui/button';
import { Card } from '../ui/card';
import { Icon } from '../ui/icon';
import { Switch } from '../ui/switch';
import { ChatNameSheet } from './chat-name-sheet';
import { FriendRow } from './friend-row';
import { friendsMarker } from './friends-marker';
import { FriendsSignIn } from './friends-sign-in';
import { RoomInviteCards } from './room-invite-card';
import { untilDate } from './until-date';

type View =
  | { name: 'loading' }
  | { name: 'guest' }
  | { name: 'failed' }
  | {
      name: 'list';
      friends: Friend[];
      links: CreatedFriendLink[];
      showPresence: boolean;
    };

type ListView = Extract<View, { name: 'list' }>;

type MadeLink = { url: string; shared: ShareState };

const isNotSignedIn = (error: unknown) =>
  error instanceof ApiError && error.code === 'NOT_SIGNED_IN';

const isRateLimited = (error: unknown) =>
  error instanceof ApiError && error.code === 'RATE_LIMITED';

export function FriendsScreen() {
  const signedIn = useSignedIn();
  const [view, setView] = useState<View>({ name: 'loading' });
  const [naming, setNaming] = useState(false);
  const [madeLink, setMadeLink] = useState<MadeLink>();
  const [making, setMaking] = useState(false);
  const [failure, setFailure] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [announcement, setAnnouncement] = useState('');
  const [now, setNow] = useState(() => Date.now());
  const live = view.name === 'list';
  const shownFriends = useRef<Friend[]>([]);
  const roomInvites = useRoomInvites();
  const { refetch: refetchInvites, apply: applyInviteEvent } = roomInvites;
  const [friendAnswers] = useState(freshAnswers);
  const [linkAnswers] = useState(freshAnswers);

  useEffect(() => {
    if (view.name === 'list') shownFriends.current = view.friends;
  }, [view]);

  const updateList = useCallback(
    (change: (list: ListView) => Partial<ListView>) =>
      setView((current) =>
        current.name === 'list' ? { ...current, ...change(current) } : current,
      ),
    [],
  );

  const changeFriends = useCallback(
    (change: (list: ListView) => Partial<ListView>) => {
      friendAnswers.changed();
      updateList(change);
    },
    [friendAnswers, updateList],
  );

  const changeLinks = (change: (links: CreatedFriendLink[]) => CreatedFriendLink[]) => {
    linkAnswers.changed();
    updateList(({ links }) => ({ links: change(links) }));
  };

  const toGuest = useCallback(() => {
    forgetSignedIn(deviceStorage());
    setView({ name: 'guest' });
  }, []);

  useEffect(() => {
    if (!signedIn) return setView({ name: 'guest' });
    const controller = new AbortController();
    const api = friendsApi(controller.signal);
    Promise.all([api.listFriends(), api.listOpenFriendLinks()])
      .then(([{ friends, showPresence }, links]) =>
        setView({ name: 'list', friends, links, showPresence }),
      )
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        if (isNotSignedIn(error)) return toGuest();
        setView({ name: 'failed' });
      });
    return () => controller.abort();
  }, [signedIn, toGuest]);

  useRenewedPresence({ enabled: live, onlyWhileVisible: true });

  useEffect(() => {
    if (!live) return;
    let close: (() => void) | undefined;
    let closed = false;
    const leaveIfSignedOut = (error: unknown) => {
      if (isNotSignedIn(error)) toGuest();
    };
    const refetch = () =>
      friendAnswers
        .ask(
          () => friendsApi().listFriends(),
          ({ friends, showPresence }) => {
            setNow(Date.now());
            updateList(() => ({ friends, showPresence }));
          },
        )
        .catch(leaveIfSignedOut);
    const refetchLinks = () =>
      linkAnswers
        .ask(
          () => friendsApi().listOpenFriendLinks(),
          (links) => updateList(() => ({ links })),
        )
        .catch(() => undefined);
    const getTicket = () =>
      friendsApi()
        .getRealtimeTicket()
        .catch((error: unknown) => {
          leaveIfSignedOut(error);
          throw error;
        });
    openRealtimeSocket<UserEvent>(getTicket, 'user-event', {
      onConnect: () => {
        void refetch();
        void refetchLinks();
        refetchInvites();
      },
      onDisconnect: () => void refetch(),
      onEvent: (event) => {
        applyInviteEvent(event);
        const said = announcementFor(shownFriends.current, event);
        if (said) setAnnouncement(said);
        setNow(Date.now());
        changeFriends(({ friends }) => ({ friends: applyUserEvent(friends, event) }));
        if (event.type === 'friend-added') void refetchLinks();
      },
    }).then(
      (opened) => (closed ? opened.close() : (close = opened.close)),
      () => undefined,
    );
    return () => {
      closed = true;
      close?.();
    };
  }, [
    live,
    updateList,
    changeFriends,
    friendAnswers,
    linkAnswers,
    refetchInvites,
    applyInviteEvent,
    toGuest,
  ]);

  const expiry = view.name === 'list' ? nextExpiry(view.friends, now) : undefined;
  useEffect(() => {
    if (expiry === undefined) return;
    const timer = setTimeout(() => setNow(Date.now()), Math.max(0, expiry - Date.now()) + 50);
    return () => clearTimeout(timer);
  }, [expiry]);

  const makeLink = async () => {
    setMaking(true);
    setFailure(undefined);
    try {
      const link = await friendsApi().createFriendLink();
      const { url } = link;
      changeLinks((links) => [link, ...links.filter(({ code }) => code !== link.code)]);
      const shared = await shareOrCopy({
        title: `${siteName} friend link`,
        text: `Be my friend on ${siteName}`,
        url,
      });
      setMadeLink({ url, shared });
    } catch (error) {
      const suspended = suspendedAccess(error);
      if (error instanceof ApiError && error.code === 'CHAT_NAME_REQUIRED') {
        setNaming(true);
      } else if (suspended) {
        setFailure(chatOffLine(suspended, 'add friends'));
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

  const toggleShowPresence = (show: boolean) =>
    act(async () => {
      await friendsApi().setShowPresence(show);
      changeFriends(() => ({ showPresence: show }));
      if (show) await friendsApi().setPresence();
    }, "Couldn't change your activity setting, try again.");

  const dropFriend = (gone: Friend) =>
    changeFriends(({ friends }) => ({
      friends: friends.filter(({ friendId }) => friendId !== gone.friendId),
    }));

  const remove = (friend: Friend) =>
    act(async () => {
      await friendsApi().removeFriend(friend.friendId);
      dropFriend(friend);
      refetchInvites();
    }, `Couldn't remove ${friend.chatName}, try again.`);

  const block = (friend: Friend) =>
    act(async () => {
      await roomChatApi().blockMember(friend.friendId);
      dropFriend(friend);
      refetchInvites();
    }, `Couldn't block ${friend.chatName}, try again.`);

  const cancel = (code: string) =>
    act(async () => {
      await friendsApi().cancelFriendLink(code);
      changeLinks((links) => links.filter((link) => link.code !== code));
    }, "Couldn't cancel the link, try again.");

  return (
    <div data-friends={friendsMarker} className="contents *:col-span-full">
      {view.name === 'list' ? (
        <span className="col-start-2! row-start-1">
          <Button variant="ink" onClick={() => void makeLink()} disabled={making}>
            <Icon name="friends" size={20} />
            Add a friend
          </Button>
        </span>
      ) : null}
      {failure ? (
        <p role="alert" className="text-sm font-bold">
          {failure}
        </p>
      ) : null}
      {madeLink && view.name === 'list' && view.links.some(({ url }) => url === madeLink.url) ? (
        <LinkCard key={madeLink.url} {...madeLink} />
      ) : null}
      {view.name === 'list' ? (
        <ActivityCard
          show={view.showPresence}
          busy={busy}
          onChange={(show) => void toggleShowPresence(show)}
        />
      ) : null}
      {view.name === 'list' ? (
        <RoomInviteCards invites={roomInvites.invites} onDismiss={roomInvites.dismiss} />
      ) : null}
      <FriendsBody
        view={view}
        now={now}
        busy={busy}
        onRemove={(friend) => void remove(friend)}
        onBlock={(friend) => void block(friend)}
      />
      <p role="status" className="sr-only">
        {announcement}
      </p>
      <p role="status" className="sr-only">
        {roomInvites.announcement}
      </p>
      {view.name === 'list' && view.links.length > 0 ? (
        <OpenLinks links={view.links} busy={busy} onCancel={(code) => void cancel(code)} />
      ) : null}
      {naming ? (
        <ChatNameSheet
          hint="Friends see this name, never your email. You can change it later."
          submitLabel="Save and make link"
          onClose={() => setNaming(false)}
          onSaved={() => {
            setNaming(false);
            void makeLink();
          }}
        />
      ) : null}
    </div>
  );
}

function FriendsBody({
  view,
  now,
  busy,
  onRemove,
  onBlock,
}: {
  view: View;
  now: number;
  busy: boolean;
  onRemove: (friend: Friend) => void;
  onBlock: (friend: Friend) => void;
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
        <h2 className="text-display-sm">Log in to see your friends</h2>
        <p className="text-soft">
          Friends are for logged-in players. They see your chat name, never your email.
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
      </Card>
    );
  }
  return (
    <div>
      {presenceGroups(view.friends, now).map(({ key, title, friends }) => (
        <section key={key} aria-labelledby={`friends-${key}`}>
          <h2 id={`friends-${key}`} className="mt-2 flex items-baseline gap-2 text-display-sm">
            {title} <span className="font-sans text-sm font-bold text-soft">{friends.length}</span>
          </h2>
          <ul aria-labelledby={`friends-${key}`}>
            {friends.map((friend) => (
              <FriendRow
                key={friend.friendId}
                friend={friend}
                presence={shownPresence(friend.presence, now)}
                busy={busy}
                onRemove={() => onRemove(friend)}
                onBlock={() => onBlock(friend)}
              />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

function ActivityCard({
  show,
  busy,
  onChange,
}: {
  show: boolean;
  busy: boolean;
  onChange: (show: boolean) => void;
}) {
  const labelId = useId();
  const hintId = useId();
  return (
    <Card>
      <div className="flex items-center justify-between gap-3">
        <div>
          <p id={labelId} className="font-display text-lg font-bold">
            Show my activity to friends
          </p>
          <p id={hintId} className="text-sm text-soft">
            {show
              ? 'Friends see when you’re online, playing a game or in a room. Never when you were last on.'
              : 'Friends don’t see when you’re on or what you play. You still see friends who turn theirs on.'}
          </p>
        </div>
        <Switch
          checked={show}
          aria-labelledby={labelId}
          aria-describedby={hintId}
          disabled={busy}
          onClick={() => onChange(!show)}
        />
      </div>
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

function LinkCard({ url, shared }: MadeLink) {
  const [copied, setCopied] = useState(shared);
  const canShare = typeof navigator.share === 'function';
  return (
    <Card>
      <h2 className="text-display-sm">Your friend link</h2>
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
    </Card>
  );
}
