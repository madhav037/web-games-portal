'use client';

import { ApiError } from '@wgp/api-contract';
import type { RoomStatus } from '@wgp/api-contract/rooms';
import { Crown } from 'lucide-react';
import { type FormEvent, useCallback, useEffect, useId, useState } from 'react';
import { forgetSignedIn } from '../../lib/account';
import { rememberAfterSignIn } from '../../lib/after-sign-in';
import { roomsApi } from '../../lib/rooms-api';
import { deviceStorage } from '../../lib/device-list';
import { roomPath } from '../../lib/seo';
import { useSignedIn } from '../../lib/use-signed-in';
import { useSignInSheet } from '../account/use-sign-in-sheet';
import { Button } from '../ui/button';
import { Field, fieldClassName } from '../ui/field';
import { ChatSurface } from './chat-surface';
import { InviteSheet } from './invite-sheet';
import { OpeningRoom, PanelFrame } from './panel-frame';
import { RoomChat } from './room-chat';
import { roomPanelMarker } from './room-panel-marker';

const roomCapacity = 8;

type Notice = { title: string; line: string };

type View =
  | { name: 'loading' }
  | { name: 'guest' }
  | { name: 'chat-name' }
  | { name: 'room'; room: RoomStatus }
  | { name: 'notice'; notice: Notice };

const notices = {
  ROOM_FULL: {
    title: 'This room is full',
    line: 'A room holds 8 friends. You can still play the game here.',
  },
  REMOVED_FROM_ROOM: {
    title: 'You were removed from this room',
    line: 'The room owner removed you. You can still play the game here.',
  },
  ROOM_CLOSED: {
    title: 'This room has closed',
    line: 'Its chat has ended, but the game still plays here.',
  },
} satisfies Record<string, Notice>;

const unreachable: Notice = {
  title: "Couldn't open the room",
  line: 'The game still plays here. Reload the page to try again.',
};

const noticeFor = (error: unknown): Notice =>
  error instanceof ApiError && error.code in notices
    ? notices[error.code as keyof typeof notices]
    : unreachable;

export function RoomPanel({ code }: { code: string }) {
  const signedIn = useSignedIn();
  const [view, setView] = useState<View>({ name: 'loading' });

  const enter = useCallback(
    async (signal?: AbortSignal) => {
      const api = roomsApi(signal);
      try {
        const room = await api.getRoomStatus(code);
        if (room.member && room.chatName) return setView({ name: 'room', room });
        if (room.removed) return setView({ name: 'notice', notice: notices.REMOVED_FROM_ROOM });
        if (room.status === 'closed') {
          return setView({ name: 'notice', notice: notices.ROOM_CLOSED });
        }
        if (!room.chatName) return setView({ name: 'chat-name' });
        setView({ name: 'room', room: await api.joinRoom(code) });
      } catch (error) {
        if (signal?.aborted) return;
        if (error instanceof ApiError && error.code === 'NOT_SIGNED_IN') {
          forgetSignedIn(deviceStorage());
          return setView({ name: 'guest' });
        }
        setView({ name: 'notice', notice: noticeFor(error) });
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
      setView({ name: 'room', room: await roomsApi().getRoomStatus(code) });
    } catch {
      return;
    }
  }, [code]);

  return (
    <>
      <ChatSurface>
        <RoomView
          code={code}
          view={view}
          onChatName={() => void enter()}
          onMembersChanged={() => void refreshMembers()}
        />
      </ChatSurface>
      <InviteSheet code={code} />
    </>
  );
}

function RoomView({
  code,
  view,
  onChatName,
  onMembersChanged,
}: {
  code: string;
  view: View;
  onChatName: () => void;
  onMembersChanged: () => void;
}) {
  if (view.name === 'loading') return <OpeningRoom marker={roomPanelMarker} />;
  if (view.name === 'guest') return <GuestCard code={code} />;
  if (view.name === 'chat-name') return <ChatNameForm onSaved={onChatName} />;
  if (view.name === 'notice') {
    return (
      <PanelFrame title={view.notice.title} marker={roomPanelMarker}>
        <p className="text-soft">{view.notice.line}</p>
      </PanelFrame>
    );
  }
  return <Room code={code} room={view.room} onMembersChanged={onMembersChanged} />;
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
}: {
  code: string;
  room: RoomStatus;
  onMembersChanged: () => void;
}) {
  return (
    <PanelFrame
      title="Room chat"
      subtitle={`${room.members.length} of ${roomCapacity} in this room`}
      marker={roomPanelMarker}
    >
      <ul aria-label="Members" className="grid gap-2">
        {room.members.map((member) => (
          <li
            key={member.memberId}
            className="flex min-h-11 flex-wrap items-center gap-2 font-display text-lg font-bold"
          >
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
          </li>
        ))}
      </ul>
      <RoomChat
        code={code}
        me={room.members.find((member) => member.you)?.memberId}
        onMembersChanged={onMembersChanged}
      />
    </PanelFrame>
  );
}
