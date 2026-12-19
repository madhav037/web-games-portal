'use client';

import { ApiError } from '@wgp/api-contract/api-error';
import type { ChatAccess, RoomMember, RoomStatus } from '@wgp/api-contract/rooms';
import {
  ArrowLeft,
  Ban,
  Crown,
  Ellipsis,
  Flag,
  LogOut,
  MessageCircle,
  Mic,
  Users,
} from 'lucide-react';
import {
  type FormEvent,
  type KeyboardEvent,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useState,
} from 'react';
import { forgetSignedIn } from '../../lib/account';
import { rememberAfterSignIn } from '../../lib/after-sign-in';
import { suspendedAccess } from '../../lib/chat-access';
import { roomChatApi } from '../../lib/room-chat-api';
import { roomLink } from '../../lib/room-link';
import { mutedIn, roomMutes, toggleMute } from '../../lib/room-mutes';
import { roomsApi } from '../../lib/rooms-api';
import { deviceStorage } from '../../lib/device-list';
import { roomPath } from '../../lib/room-path';
import { useDeviceList } from '../../lib/use-device-list';
import { useSignedIn } from '../../lib/use-signed-in';
import { useSignInSheet } from '../account/use-sign-in-sheet';
import { Button } from '../ui/button';
import { Field, fieldClassName } from '../ui/field';
import { ChatAccessNotice, chatAccessTitle } from './chat-access-notice';
import { ChatSurface, useChatSurface } from './chat-surface';
import { InviteSheet } from './invite-sheet';
import { OpeningRoom, PanelFrame } from './panel-frame';
import { PlayWithFriendsButton } from './play-with-friends-button';
import { ReportView, type ReportTarget } from './report-view';
import { type Departure, RoomChat } from './room-chat';
import { roomPanelMarker } from './room-panel-marker';
import { VoiceBar } from './voice-bar';

const roomCapacity = 8;

type Notice = { title: string; line: string; next?: 'new-room' | 'rejoin' };

type View =
  | { name: 'loading' }
  | { name: 'guest' }
  | { name: 'chat-name' }
  | { name: 'room'; room: RoomStatus }
  | { name: 'suspended'; access: ChatAccess; voice: boolean }
  | { name: 'notice'; notice: Notice };

const notices = {
  ROOM_FULL: {
    title: 'This room is full',
    line: 'A room holds 8 friends. You can still play the game here, or make a room of your own.',
    next: 'new-room',
  },
  REMOVED_FROM_ROOM: {
    title: 'You were removed from this room',
    line: 'The room owner removed you. You can still play the game here.',
    next: 'new-room',
  },
  ROOM_CLOSED: {
    title: 'This room has closed',
    line: 'Its chat has ended, but the game still plays here.',
    next: 'new-room',
  },
} satisfies Record<string, Notice>;

const leftRoom: Notice = {
  title: 'You left this room',
  line: 'The game still plays here. You can join the chat again through the same link.',
  next: 'rejoin',
};

const departures: Record<Departure, Notice> = {
  'member-left': leftRoom,
  'member-removed': notices.REMOVED_FROM_ROOM,
};

const unreachable: Notice = {
  title: "Couldn't open the room",
  line: 'The game still plays here. Reload the page to try again.',
};

const noticeFor = (error: unknown): Notice =>
  error instanceof ApiError && error.code in notices
    ? notices[error.code as keyof typeof notices]
    : unreachable;

function settledView(room: RoomStatus): View | null {
  if (room.chatAccess.state !== 'ok') {
    return { name: 'suspended', access: room.chatAccess, voice: room.voiceEnabled };
  }
  if (room.removed) return { name: 'notice', notice: notices.REMOVED_FROM_ROOM };
  if (room.status === 'closed') return { name: 'notice', notice: notices.ROOM_CLOSED };
  if (room.member && room.chatName) return { name: 'room', room };
  return null;
}

export function RoomPanel({ code, gameSlug }: { code: string; gameSlug: string }) {
  const signedIn = useSignedIn();
  const [view, setView] = useState<View>({ name: 'loading' });

  const enter = useCallback(
    async (signal?: AbortSignal) => {
      const api = roomsApi(signal);
      try {
        const room = await api.getRoomStatus(code);
        const settled = settledView(room);
        if (settled) return setView(settled);
        if (!room.chatName) return setView({ name: 'chat-name' });
        setView({ name: 'room', room: await api.joinRoom(code) });
      } catch (error) {
        if (signal?.aborted) return;
        if (error instanceof ApiError && error.code === 'NOT_SIGNED_IN') {
          forgetSignedIn(deviceStorage());
          return setView({ name: 'guest' });
        }
        const access = suspendedAccess(error);
        setView(
          access
            ? { name: 'suspended', access, voice: false }
            : { name: 'notice', notice: noticeFor(error) },
        );
      }
    },
    [code],
  );

  useEffect(() => {
    if (!signedIn) return setView({ name: 'guest' });
    const controller = new AbortController();
    void enter(controller.signal);
    return () => controller.abort();
  }, [signedIn, enter]);

  const refreshMembers = useCallback(async () => {
    try {
      const settled = settledView(await roomsApi().getRoomStatus(code));
      if (settled) setView((shown) => (shown.name === 'room' ? settled : shown));
    } catch {
      return;
    }
  }, [code]);

  const depart = useCallback(
    async (how: Departure) => {
      const room = await roomsApi()
        .getRoomStatus(code)
        .catch(() => undefined);
      setView(
        room && room.chatAccess.state !== 'ok'
          ? { name: 'suspended', access: room.chatAccess, voice: room.voiceEnabled }
          : { name: 'notice', notice: departures[how] },
      );
    },
    [code],
  );

  return (
    <>
      <ChatSurface>
        <RoomView
          code={code}
          gameSlug={gameSlug}
          view={view}
          onEnter={() => void enter()}
          onMembersChanged={() => void refreshMembers()}
          onDeparted={(how) => void depart(how)}
        />
      </ChatSurface>
      <InviteSheet code={code} />
    </>
  );
}

function RoomView({
  code,
  gameSlug,
  view,
  onEnter,
  onMembersChanged,
  onDeparted,
}: {
  code: string;
  gameSlug: string;
  view: View;
  onEnter: () => void;
  onMembersChanged: () => void;
  onDeparted: (how: Departure) => void;
}) {
  if (view.name === 'loading') return <OpeningRoom marker={roomPanelMarker} />;
  if (view.name === 'guest') return <GuestCard code={code} />;
  if (view.name === 'chat-name') return <ChatNameForm onSaved={onEnter} />;
  if (view.name === 'suspended') {
    return (
      <PanelFrame title={chatAccessTitle(view.access)} marker={roomPanelMarker}>
        <ChatAccessNotice access={view.access} voice={view.voice} />
      </PanelFrame>
    );
  }
  if (view.name === 'notice') {
    const { title, line, next } = view.notice;
    return (
      <PanelFrame title={title} marker={roomPanelMarker}>
        <p className="text-soft">{line}</p>
        {next === 'new-room' ? (
          <span>
            <PlayWithFriendsButton
              slug={gameSlug}
              icon={<Users size={20} strokeWidth={2.5} aria-hidden="true" />}
              label="Start a new room"
              variant={view.notice === notices.ROOM_CLOSED ? 'ink' : 'outline'}
            />
          </span>
        ) : null}
        {next === 'rejoin' ? (
          <span>
            <Button variant="outline" size="sm" onClick={onEnter}>
              Join again
            </Button>
          </span>
        ) : null}
      </PanelFrame>
    );
  }
  return (
    <Room
      code={code}
      room={view.room}
      onMembersChanged={onMembersChanged}
      onDeparted={onDeparted}
    />
  );
}

function GuestCard({ code }: { code: string }) {
  const signInSheet = useSignInSheet();
  return (
    <PanelFrame title="Sign in to chat with your friends" marker={roomPanelMarker}>
      <p className="text-soft">
        The game works without an account. Chat is for friends who are signed in.
      </p>
      <Button
        variant="ink"
        size="sm"
        onClick={() => {
          rememberAfterSignIn({ returnTo: roomPath(code) });
          signInSheet.open('room');
        }}
      >
        Sign in
      </Button>
      {signInSheet.sheet}
    </PanelFrame>
  );
}

function ChatNameForm({ onSaved }: { onSaved: () => void }) {
  const id = useId();
  const [saving, setSaving] = useState(false);
  const [failure, setFailure] = useState<string>();

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const chatName = String(new FormData(event.currentTarget).get('chatName')).trim();
    setSaving(true);
    setFailure(undefined);
    try {
      await roomsApi().setChatName(chatName);
      onSaved();
    } catch (error) {
      setSaving(false);
      setFailure(
        error instanceof ApiError && error.code === 'VALIDATION_FAILED'
          ? 'Use 2 to 20 letters, numbers, spaces, - or _.'
          : "Couldn't save the name, try again.",
      );
    }
  };

  return (
    <PanelFrame title="Pick a chat name" marker={roomPanelMarker}>
      <p className="text-soft">
        Friends in this room see this name, never your email. You can change it later.
      </p>
      <form onSubmit={save} className="grid gap-3.5">
        {failure ? (
          <p role="alert" className="text-sm font-bold">
            {failure}
          </p>
        ) : null}
        <Field id={id} label="Chat name">
          <input
            id={id}
            name="chatName"
            required
            minLength={2}
            maxLength={20}
            pattern="[A-Za-z0-9_\-][A-Za-z0-9 _\-]*[A-Za-z0-9_\-]"
            autoComplete="nickname"
            aria-describedby={`${id}-hint`}
            className={fieldClassName}
          />
        </Field>
        <p id={`${id}-hint`} className="text-sm text-soft">
          2 to 20 letters, numbers, spaces, - or _
        </p>
        <Button variant="ink" size="sm" type="submit" disabled={saving}>
          Join the chat
        </Button>
      </form>
    </PanelFrame>
  );
}

function Room({
  code,
  room,
  onMembersChanged,
  onDeparted,
}: {
  code: string;
  room: RoomStatus;
  onMembersChanged: () => void;
  onDeparted: (how: Departure) => void;
}) {
  const [tab, setTab] = useState<RoomTab>('chat');
  const [link] = useState(roomLink);
  const [reporting, setReporting] = useState<ReportTarget>();
  const muted = mutedIn(useDeviceList(roomMutes) ?? [], code);
  const blocked = useMemo(
    () => new Set(room.members.filter((member) => member.blocked).map((member) => member.memberId)),
    [room.members],
  );
  const hidden = useMemo(() => new Set([...muted, ...blocked]), [muted, blocked]);
  const tabsId = useId();
  const me = room.members.find((member) => member.you)?.memberId;
  const openChat = useChatSurface()?.openChat;

  const setBlock = async (memberId: string, block: boolean) => {
    try {
      const api = roomChatApi();
      await (block ? api.blockMember(memberId) : api.unblockMember(memberId));
      onMembersChanged();
      return true;
    } catch {
      return false;
    }
  };

  return (
    <>
      {room.voiceEnabled ? (
        <VoiceBar
          code={code}
          room={room}
          link={link}
          me={me}
          muted={hidden}
          onReport={(memberId, chatName) => {
            setReporting({ memberId, chatName, inVoice: true });
            openChat?.();
          }}
          onSuspended={() => onDeparted('member-left')}
        />
      ) : null}
      <PanelFrame
        title={
          reporting
            ? `Report ${reporting.chatName}${reporting.message ? '’s message' : ''}`
            : 'Room chat'
        }
        subtitle={reporting ? undefined : `${room.members.length} of ${roomCapacity} in this room`}
        marker={roomPanelMarker}
        action={
          reporting ? (
            <Button
              variant="icon"
              tone="outline"
              aria-label="Back to chat"
              onClick={() => setReporting(undefined)}
            >
              <ArrowLeft size={20} strokeWidth={2.5} aria-hidden="true" />
            </Button>
          ) : null
        }
      >
        {reporting ? (
          <ReportView
            key={reporting.message?.id ?? reporting.memberId}
            code={code}
            target={reporting}
            blocked={blocked.has(reporting.memberId)}
            onBlock={() => setBlock(reporting.memberId, true)}
            onDone={() => setReporting(undefined)}
          />
        ) : (
          <RoomTabs id={tabsId} tab={tab} count={room.members.length} onPick={setTab} />
        )}
        <div
          id={`${tabsId}-friends`}
          role="tabpanel"
          aria-labelledby={`${tabsId}-friends-tab`}
          hidden={tab !== 'friends' || reporting !== undefined}
          className="grid gap-3.5"
        >
          <MemberList
            code={code}
            room={room}
            muted={muted}
            onMembersChanged={onMembersChanged}
            onBlock={setBlock}
            onReport={(member) => {
              setTab('chat');
              setReporting(member);
            }}
            onLeft={() => onDeparted('member-left')}
          />
        </div>
        <div
          id={`${tabsId}-chat`}
          role="tabpanel"
          aria-labelledby={`${tabsId}-chat-tab`}
          hidden={tab !== 'chat' || reporting !== undefined}
          className="grid gap-3.5"
        >
          <RoomChat
            code={code}
            me={me}
            muted={hidden}
            link={link}
            onMembersChanged={onMembersChanged}
            onDeparted={onDeparted}
            onReport={(message) =>
              setReporting({ memberId: message.memberId, chatName: message.chatName, message })
            }
          />
        </div>
      </PanelFrame>
    </>
  );
}

type RoomTab = 'chat' | 'friends';

function RoomTabs({
  id,
  tab,
  count,
  onPick,
}: {
  id: string;
  tab: RoomTab;
  count: number;
  onPick: (tab: RoomTab) => void;
}) {
  const tabs = [
    { name: 'chat', label: 'Chat', icon: MessageCircle },
    { name: 'friends', label: 'Friends', icon: Users },
  ] as const;

  const step = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    const next = tab === 'chat' ? 'friends' : 'chat';
    onPick(next);
    document.getElementById(`${id}-${next}-tab`)?.focus();
  };

  return (
    <div
      role="tablist"
      aria-label="Room"
      onKeyDown={step}
      className="flex gap-1 border-b-line border-skeleton pb-1.5"
    >
      {tabs.map(({ name, label, icon: TabIcon }) => (
        <button
          key={name}
          id={`${id}-${name}-tab`}
          type="button"
          role="tab"
          aria-selected={tab === name}
          aria-controls={`${id}-${name}`}
          tabIndex={tab === name ? 0 : -1}
          onClick={() => onPick(name)}
          className="inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-full font-display text-base font-bold whitespace-nowrap aria-selected:bg-bar aria-selected:text-white"
        >
          <TabIcon size={18} strokeWidth={2.5} aria-hidden="true" />
          {label}
          {name === 'friends' ? <span>{count}</span> : null}
        </button>
      ))}
    </div>
  );
}

function MemberList({
  code,
  room,
  muted,
  onMembersChanged,
  onBlock,
  onReport,
  onLeft,
}: {
  code: string;
  room: RoomStatus;
  muted: ReadonlySet<string>;
  onMembersChanged: () => void;
  onBlock: (memberId: string, block: boolean) => Promise<boolean>;
  onReport: (member: RoomMember) => void;
  onLeft: () => void;
}) {
  const [confirming, setConfirming] = useState<string>();
  const [opened, setOpened] = useState<string>();
  const moreId = useId();
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string>();

  const act = async (action: () => Promise<void>, failed: string) => {
    setBusy(true);
    setFailure(undefined);
    try {
      await action();
      return true;
    } catch {
      setFailure(failed);
      return false;
    } finally {
      setBusy(false);
    }
  };

  const remove = async (memberId: string) => {
    if (
      await act(
        () => roomChatApi().removeMember(code, memberId),
        "Couldn't remove them, try again.",
      )
    ) {
      setConfirming(undefined);
      onMembersChanged();
    }
  };

  const block = (member: RoomMember, blocking: boolean) =>
    act(
      async () => {
        if (!(await onBlock(member.memberId, blocking))) throw new Error('not saved');
      },
      `Couldn't ${blocking ? 'block' : 'unblock'} ${member.chatName}, try again.`,
    );

  const blockedNames = room.members.filter((member) => member.blocked).map((m) => m.chatName);

  const leave = async () => {
    if (await act(() => roomChatApi().leaveRoom(code), "Couldn't leave the room, try again.")) {
      onLeft();
    }
  };

  return (
    <>
      <p className="text-sm text-soft">
        Mute: hide messages and voice from someone, on this device. Block: neither of you sees the
        other&apos;s messages or hears the other in Voice, in any room. Nobody is told. Only the
        room owner can remove someone.
      </p>
      {failure ? (
        <p role="alert" className="text-sm font-bold">
          {failure}
        </p>
      ) : null}
      <ul aria-label="Members" className="grid gap-2">
        {room.members.map((member) => (
          <li key={member.memberId} className="grid gap-2">
            <span className="flex min-h-11 flex-wrap items-center gap-2 font-display text-lg font-bold">
              <span className="mr-auto flex flex-wrap items-center gap-2">
                {member.chatName}
                {member.you ? (
                  <span className="rounded-sm bg-skeleton px-1.5 font-sans text-xs font-extrabold">
                    You
                  </span>
                ) : null}
                {member.owner ? (
                  <span className="inline-flex items-center gap-1 rounded-sm sun-surface px-1.5 font-sans text-xs font-extrabold">
                    <Crown size={16} strokeWidth={2.5} aria-hidden="true" />
                    Owner
                  </span>
                ) : null}
                {room.voice.includes(member.memberId) ? (
                  <span className="inline-flex items-center gap-1 rounded-sm bg-skeleton px-1.5 font-sans text-xs font-extrabold">
                    <Mic size={14} strokeWidth={2.5} aria-hidden="true" />
                    In Voice
                  </span>
                ) : null}
                {member.blocked ? (
                  <span className="inline-flex items-center gap-1 rounded-sm bg-skeleton px-1.5 font-sans text-xs font-extrabold text-soft">
                    <Ban size={14} strokeWidth={2.5} aria-hidden="true" />
                    Blocked
                  </span>
                ) : null}
              </span>
              {member.you ? null : member.blocked ? (
                <Button
                  variant="outline"
                  size="sm"
                  disabled={busy}
                  onClick={() => void block(member, false)}
                >
                  Unblock<span className="sr-only"> {member.chatName}</span>
                </Button>
              ) : (
                <>
                  <Button
                    variant="outline"
                    size="sm"
                    aria-pressed={muted.has(member.memberId)}
                    onClick={() => toggleMute(deviceStorage(), code, member.memberId)}
                  >
                    {muted.has(member.memberId) ? 'Muted' : 'Mute'}
                    <span className="sr-only"> {member.chatName}: hide messages and voice</span>
                  </Button>
                  <Button
                    variant="icon"
                    aria-label={`More for ${member.chatName}`}
                    aria-expanded={opened === member.memberId}
                    aria-controls={`${moreId}-${member.memberId}`}
                    onClick={() =>
                      setOpened((shown) =>
                        shown === member.memberId ? undefined : member.memberId,
                      )
                    }
                  >
                    <Ellipsis size={20} strokeWidth={2.5} aria-hidden="true" />
                  </Button>
                </>
              )}
              {room.owner && !member.you ? (
                <Button
                  variant="text"
                  aria-expanded={confirming === member.memberId}
                  onClick={() => setConfirming(member.memberId)}
                >
                  Remove
                </Button>
              ) : null}
            </span>
            {opened === member.memberId && !member.you && !member.blocked ? (
              <div
                id={`${moreId}-${member.memberId}`}
                className="grid justify-items-start gap-2 rounded-md bg-ground p-3"
              >
                <Button variant="outline" size="sm" onClick={() => onReport(member)}>
                  <Flag size={18} strokeWidth={2.5} aria-hidden="true" />
                  Report {member.chatName}
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={busy}
                  onClick={() => void block(member, true)}
                >
                  <Ban size={18} strokeWidth={2.5} aria-hidden="true" />
                  Block {member.chatName}
                </Button>
                <p className="text-sm text-soft">
                  Block hides {member.chatName}&rsquo;s messages from you and yours from{' '}
                  {member.chatName}, in every room. {member.chatName} isn&rsquo;t told.
                </p>
              </div>
            ) : null}
            {confirming === member.memberId ? (
              <div
                role="group"
                aria-label={`Remove ${member.chatName}`}
                className="grid gap-2 rounded-md bg-skeleton p-3 text-sm font-bold"
              >
                <p>
                  Remove {member.chatName} from this room? They can&apos;t come back through this
                  link.
                </p>
                <span className="flex flex-wrap gap-2">
                  <Button
                    variant="ink"
                    size="sm"
                    disabled={busy}
                    onClick={() => void remove(member.memberId)}
                  >
                    Remove {member.chatName}
                  </Button>
                  <Button variant="outline" size="sm" onClick={() => setConfirming(undefined)}>
                    Cancel
                  </Button>
                </span>
              </div>
            ) : null}
          </li>
        ))}
      </ul>
      {blockedNames.map((name) => (
        <p key={name} className="text-sm text-soft">
          {name}&apos;s messages are hidden because you blocked {name}.
        </p>
      ))}
      <span>
        <Button variant="text" disabled={busy} onClick={() => void leave()}>
          <LogOut size={18} strokeWidth={2.5} aria-hidden="true" />
          Leave room
        </Button>
      </span>
    </>
  );
}
