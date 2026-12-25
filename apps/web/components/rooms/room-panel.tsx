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
  type KeyboardEvent,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react';
import { forgetSignedIn } from '../../lib/account';
import { rememberAfterSignIn } from '../../lib/after-sign-in';
import { suspendedAccess } from '../../lib/chat-access';
import { roomChatApi } from '../../lib/room-chat-api';
import { membersNote } from '../../lib/room-changes';
import { roomLink } from '../../lib/room-link';
import { gamePath } from '../../lib/game-path';
import { mutedIn, roomMutes, toggleMute } from '../../lib/room-mutes';
import { roomsApi } from '../../lib/rooms-api';
import { deviceStorage } from '../../lib/device-list';
import { roomPath } from '../../lib/room-path';
import { useDeviceList } from '../../lib/use-device-list';
import { useOnline } from '../../lib/use-online';
import { useRenewedPresence } from '../../lib/use-renewed-presence';
import { useRoomInvites } from '../../lib/use-room-invites';
import { useSignedIn } from '../../lib/use-signed-in';
import { useSignInSheet } from '../account/use-sign-in-sheet';
import { RoomInviteCards } from '../friends/room-invite-card';
import { Button } from '../ui/button';
import { InlineConfirm } from '../ui/inline-confirm';
import { ChatAccessNotice, chatAccessTitle } from './chat-access-notice';
import { ChatNameForm } from './chat-name-form';
import { ChatSurface, useChatSurface } from './chat-surface';
import { InviteSheet } from './invite-sheet';
import { OpeningRoom, PanelFrame } from './panel-frame';
import { PlayWithFriendsButton } from './play-with-friends-button';
import { ReportView, type ReportTarget } from './report-view';
import { type Departure, RoomChat } from './room-chat';
import { roomPanelMarker } from './room-panel-marker';
import { VoiceBar } from './voice-bar';

const roomCapacity = 8;
const noteShownMs = 15_000;

type Notice = { title: string; line: string; next?: 'new-room' | 'rejoin'; alone?: true };

type View =
  | { name: 'loading' }
  | { name: 'guest' }
  | { name: 'chat-name' }
  | { name: 'room'; room: RoomStatus; note?: string }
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
  alone: true,
};

const leftLast: Notice = {
  title: 'You left this room',
  line: 'You were the last one, so the room has closed. The game still plays here.',
  next: 'new-room',
  alone: true,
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
    const controller = new AbortController();
    if (signedIn) {
      void enter(controller.signal);
    } else {
      setView({ name: 'guest' });
      roomsApi(controller.signal)
        .getRoom(code)
        .then(
          ({ status }) => {
            if (status === 'closed') setView({ name: 'notice', notice: notices.ROOM_CLOSED });
          },
          () => undefined,
        );
    }
    return () => controller.abort();
  }, [signedIn, enter, code]);

  const refreshMembers = useCallback(async () => {
    try {
      const room = await roomsApi().getRoomStatus(code);
      const settled: View | null =
        !room.member && !room.removed && room.chatAccess.state === 'ok'
          ? { name: 'notice', notice: room.status === 'closed' ? leftLast : leftRoom }
          : settledView(room);
      if (!settled) return;
      setView((shown) => {
        if (shown.name !== 'room') return shown;
        if (settled.name !== 'room') return settled;
        const note = membersNote(shown.room.members, settled.room.members) ?? shown.note;
        return { ...settled, note };
      });
    } catch (error) {
      if (error instanceof ApiError && error.code === 'NOT_SIGNED_IN') {
        forgetSignedIn(deviceStorage());
      }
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
          : {
              name: 'notice',
              notice:
                how === 'member-left' && room?.status === 'closed' ? leftLast : departures[how],
            },
      );
    },
    [code],
  );

  const note = view.name === 'room' ? view.note : undefined;
  const online = useOnline();
  const [reconnecting, setReconnecting] = useState(false);
  const notice = view.name === 'notice' ? view.notice : undefined;
  const inRoom = view.name === 'room';

  useEffect(() => {
    if (notice !== unreachable) return;
    const controller = new AbortController();
    const retry = () => void enter(controller.signal);
    window.addEventListener('online', retry);
    return () => {
      controller.abort();
      window.removeEventListener('online', retry);
    };
  }, [notice, enter]);

  useEffect(() => {
    if (!note) return;
    const timer = setTimeout(
      () => setView((shown) => (shown.name === 'room' ? { ...shown, note: undefined } : shown)),
      noteShownMs,
    );
    return () => clearTimeout(timer);
  }, [note]);

  return (
    <>
      <ChatSurface
        status={
          !online ? "You're offline" : inRoom && reconnecting ? 'Reconnecting…' : notice?.title
        }
        news={note}
      >
        <RoomView
          code={code}
          gameSlug={gameSlug}
          view={view}
          onEnter={() => void enter()}
          reconnecting={reconnecting}
          onReconnecting={setReconnecting}
          onMembersChanged={() => void refreshMembers()}
          onDeparted={(how) => void depart(how)}
        />
      </ChatSurface>
      <InviteSheet
        code={code}
        newRoomFor={notice === notices.ROOM_CLOSED || notice === leftLast ? gameSlug : undefined}
        memberIds={
          view.name === 'room' ? view.room.members.map((member) => member.memberId) : undefined
        }
      />
    </>
  );
}

function RoomView({
  code,
  gameSlug,
  view,
  onEnter,
  reconnecting,
  onReconnecting,
  onMembersChanged,
  onDeparted,
}: {
  code: string;
  gameSlug: string;
  view: View;
  onEnter: () => void;
  reconnecting: boolean;
  onReconnecting: (reconnecting: boolean) => void;
  onMembersChanged: () => void;
  onDeparted: (how: Departure) => void;
}) {
  if (view.name === 'loading') return <OpeningRoom marker={roomPanelMarker} />;
  if (view.name === 'guest') return <GuestCard code={code} />;
  if (view.name === 'chat-name') return <RoomChatName onSaved={onEnter} />;
  if (view.name === 'suspended') {
    return (
      <PanelFrame title={chatAccessTitle(view.access)} marker={roomPanelMarker}>
        <ChatAccessNotice access={view.access} voice={view.voice} />
      </PanelFrame>
    );
  }
  if (view.name === 'notice') {
    const { title, line, next, alone } = view.notice;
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
        {alone ? (
          <span>
            <Button variant="text" href={gamePath(gameSlug)}>
              Keep playing on your own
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
      note={view.note}
      reconnecting={reconnecting}
      onReconnecting={onReconnecting}
      onMembersChanged={onMembersChanged}
      onDeparted={onDeparted}
    />
  );
}

function GuestCard({ code }: { code: string }) {
  const signInSheet = useSignInSheet();
  return (
    <PanelFrame title="Log in to chat with your friends" marker={roomPanelMarker}>
      <p className="text-soft">
        The game works without an account. Chat is for friends who are logged in.
      </p>
      <Button
        variant="ink"
        size="sm"
        onClick={() => {
          rememberAfterSignIn({ returnTo: roomPath(code) });
          signInSheet.open('room');
        }}
      >
        Log in
      </Button>
      {signInSheet.sheet}
    </PanelFrame>
  );
}

function RoomChatName({ onSaved }: { onSaved: () => void }) {
  return (
    <PanelFrame title="Pick a chat name" marker={roomPanelMarker}>
      <ChatNameForm
        hint="Friends in this room see this name, never your email. You can change it later."
        submitLabel="Join the chat"
        onSaved={onSaved}
      />
    </PanelFrame>
  );
}

function Room({
  code,
  room,
  note,
  reconnecting,
  onReconnecting,
  onMembersChanged,
  onDeparted,
}: {
  code: string;
  room: RoomStatus;
  note: string | undefined;
  reconnecting: boolean;
  onReconnecting: (reconnecting: boolean) => void;
  onMembersChanged: () => void;
  onDeparted: (how: Departure) => void;
}) {
  const [tab, setTab] = useState<RoomTab>('chat');
  const [link] = useState(roomLink);
  const [reporting, setReporting] = useState<ReportTarget>();
  const [leaving, setLeaving] = useState(false);
  const leaveButton = useRef<HTMLButtonElement>(null);
  useRenewedPresence({ roomCode: code });
  const roomInvites = useRoomInvites(code);
  const chatSurface = useChatSurface();
  const announce = chatSurface?.announce;
  useEffect(() => {
    if (roomInvites.announcement) announce?.(roomInvites.announcement);
  }, [roomInvites.announcement, announce]);
  const account = useMemo(
    () => ({ onConnect: roomInvites.refetch, onEvent: roomInvites.apply }),
    [roomInvites.refetch, roomInvites.apply],
  );
  const muted = mutedIn(useDeviceList(roomMutes) ?? [], code);
  const blocked = useMemo(
    () => new Set(room.members.filter((member) => member.blocked).map((member) => member.memberId)),
    [room.members],
  );
  const hidden = useMemo(() => new Set([...muted, ...blocked]), [muted, blocked]);
  const tabsId = useId();
  const me = room.members.find((member) => member.you)?.memberId;
  const openChat = chatSurface?.openChat;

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
          ) : (
            <Button
              ref={leaveButton}
              variant="text"
              aria-expanded={leaving}
              onClick={() => setLeaving(!leaving)}
            >
              <LogOut size={18} strokeWidth={2.5} aria-hidden="true" />
              Leave<span className="sr-only"> room</span>
            </Button>
          )
        }
      >
        {leaving && !reporting ? (
          <LeaveRoom
            code={code}
            room={room}
            onLeft={() => onDeparted('member-left')}
            onCancel={() => {
              setLeaving(false);
              leaveButton.current?.focus();
            }}
          />
        ) : null}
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
          <>
            <RoomTabs id={tabsId} tab={tab} count={room.members.length} onPick={setTab} />
            <RoomNews reconnecting={reconnecting} note={note} />
          </>
        )}
        <div
          id={`${tabsId}-friends`}
          role="tabpanel"
          aria-labelledby={`${tabsId}-friends-tab`}
          hidden={tab !== 'friends' || reporting !== undefined}
          className="grid grid-cols-1 gap-3.5 wrap-anywhere in-data-sheet:flex-none"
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
          />
        </div>
        <div
          id={`${tabsId}-chat`}
          role="tabpanel"
          aria-labelledby={`${tabsId}-chat-tab`}
          hidden={tab !== 'chat' || reporting !== undefined}
          className={chatPanelClassName}
        >
          <RoomInviteCards invites={roomInvites.invites} onDismiss={roomInvites.dismiss} />
          <RoomChat
            account={account}
            code={code}
            me={me}
            muted={hidden}
            link={link}
            nameOf={(id) => room.members.find(({ memberId }) => memberId === id)?.chatName}
            onReconnecting={onReconnecting}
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

function RoomNews({ reconnecting, note }: { reconnecting: boolean; note: string | undefined }) {
  const online = useOnline();
  const line = !online
    ? "You're offline. New messages show up when you're back."
    : reconnecting
      ? 'Reconnecting…'
      : note;
  return line ? (
    <p
      role="status"
      className="flex-none rounded-md bg-skeleton px-4 py-2 text-sm font-bold wrap-anywhere"
    >
      {line}
    </p>
  ) : null;
}

const chatPanelClassName =
  'grid gap-3.5 in-data-sheet:flex in-data-sheet:min-h-0 in-data-sheet:flex-1 in-data-sheet:flex-col in-data-sheet:gap-2.5';

function leavingLine({ members, owner }: RoomStatus): string {
  const heir = members.find((member) => !member.you);
  if (!heir) return 'Leave this room? You are the last one here, so it closes for good.';
  return owner
    ? `Leave this room? ${heir.chatName} becomes the owner. You can come back through the same link.`
    : 'Leave this room? Your friends stay, and you can come back through the same link.';
}

function LeaveRoom({
  code,
  room,
  onLeft,
  onCancel,
}: {
  code: string;
  room: RoomStatus;
  onLeft: () => void;
  onCancel: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  const leave = async () => {
    setBusy(true);
    setFailed(false);
    try {
      await roomChatApi().leaveRoom(code);
      onLeft();
    } catch {
      setBusy(false);
      setFailed(true);
    }
  };

  return (
    <div className="grid flex-none gap-2">
      {failed ? (
        <p role="alert" className="text-sm font-bold">
          Couldn&apos;t leave the room, try again.
        </p>
      ) : null}
      <InlineConfirm
        label="Leave room"
        confirmLabel="Leave room"
        busy={busy}
        onConfirm={() => void leave()}
        onCancel={onCancel}
      >
        {leavingLine(room)}
      </InlineConfirm>
    </div>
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
      className="flex flex-none gap-1 border-b-line border-skeleton pb-1.5 in-data-sheet:[@container(max-height:23rem)]:group-has-[input:focus]/panel:hidden"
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
}: {
  code: string;
  room: RoomStatus;
  muted: ReadonlySet<string>;
  onMembersChanged: () => void;
  onBlock: (memberId: string, block: boolean) => Promise<boolean>;
  onReport: (member: RoomMember) => void;
}) {
  const [confirming, setConfirming] = useState<string>();
  const [blocking, setBlocking] = useState<string>();
  const [opened, setOpened] = useState<string>();
  const [renaming, setRenaming] = useState(false);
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

  return (
    <>
      {failure ? (
        <p role="alert" className="text-sm font-bold">
          {failure}
        </p>
      ) : null}
      <ul aria-label="Members" className="grid grid-cols-1 gap-2">
        {room.members.map((member) => (
          <li key={member.memberId} className="grid grid-cols-1 gap-2">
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
              {member.you ? (
                <Button
                  variant="text"
                  aria-expanded={renaming}
                  onClick={() => setRenaming(!renaming)}
                >
                  Change name
                </Button>
              ) : member.blocked ? (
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
            {member.you && renaming ? (
              <ChatNameForm
                hint="Friends see your new name on your next message."
                submitLabel="Save name"
                onSaved={() => {
                  setRenaming(false);
                  onMembersChanged();
                }}
              />
            ) : null}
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
                  aria-expanded={blocking === member.memberId}
                  onClick={() => setBlocking(member.memberId)}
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
            {blocking === member.memberId && !member.blocked ? (
              <InlineConfirm
                label={`Block ${member.chatName}`}
                confirmLabel="Block"
                busy={busy}
                onConfirm={() =>
                  void block(member, true).then((done) => done && setBlocking(undefined))
                }
                onCancel={() => setBlocking(undefined)}
              >
                Block {member.chatName}? If you are friends, you&apos;ll leave each other&apos;s
                friends list. Neither of you sees the other&apos;s messages or hears the other in
                Voice, in any room. {member.chatName} isn&apos;t told.
              </InlineConfirm>
            ) : null}
            {confirming === member.memberId ? (
              <InlineConfirm
                label={`Remove ${member.chatName}`}
                confirmLabel={`Remove ${member.chatName}`}
                busy={busy}
                onConfirm={() => void remove(member.memberId)}
                onCancel={() => setConfirming(undefined)}
              >
                Remove {member.chatName} from this room? They can&apos;t come back through this
                link.
              </InlineConfirm>
            ) : null}
          </li>
        ))}
      </ul>
      {blockedNames.map((name) => (
        <p key={name} className="text-sm text-soft">
          {name}&apos;s messages are hidden because you blocked {name}.
        </p>
      ))}
      <p className="text-sm text-soft">
        Mute: hide messages and voice from someone, on this device. Block: neither of you sees the
        other&apos;s messages or hears the other in Voice, in any room. Nobody is told. Only the
        room owner can remove someone.
      </p>
    </>
  );
}
