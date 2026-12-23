'use client';

import { ApiError } from '@wgp/api-contract/api-error';
import type { ChatMessage } from '@wgp/api-contract/room-chat';
import { ArrowDown, Flag, SendHorizontal } from 'lucide-react';
import { type FormEvent, useCallback, useEffect, useId, useRef, useState } from 'react';
import { arrivedFromOthers, mergeMessages, messagesSince } from '../../lib/chat-messages';
import { roomChatApi } from '../../lib/room-chat-api';
import { withReturned } from '../../lib/returned-draft';
import type { UserEvent } from '../../lib/friend-presence';
import type { RoomLink } from '../../lib/room-link';
import { openRoomSocket, type RoomSocket } from '../../lib/room-socket';
import { Button } from '../ui/button';
import { fieldClassName } from '../ui/field';
import { bubbleClassName, ChatNotice } from './chat-parts';
import { useChatSurface } from './chat-surface';

const nearNewestPx = 48;

export type Departure = 'member-left' | 'member-removed';

export interface AccountEvents {
  onConnect(): void;
  onEvent(event: UserEvent): void;
}

export function RoomChat({
  code,
  me,
  muted,
  link,
  nameOf,
  onReconnecting,
  onMembersChanged,
  onDeparted,
  onReport,
  account,
}: {
  code: string;
  me: string | undefined;
  link: RoomLink;
  muted: ReadonlySet<string>;
  nameOf: (memberId: string) => string | undefined;
  onReconnecting: (reconnecting: boolean) => void;
  onMembersChanged: () => void;
  onDeparted: (how: Departure) => void;
  onReport: (message: ChatMessage) => void;
  account?: AccountEvents;
}) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [selected, setSelected] = useState<string>();
  const newest = useRef<string>(undefined);
  const handlers = useRef({ me, nameOf, onReconnecting, onMembersChanged, onDeparted, account });
  const log = useRef<HTMLDivElement>(null);
  const following = useRef(true);
  const [behind, setBehind] = useState(false);
  const [historyLoaded, setHistoryLoaded] = useState(false);
  const countingArrivals = useRef(false);
  const noteArrived = useChatSurface()?.noteArrived;
  const shown = messages.filter((message) => !muted.has(message.memberId));
  const mutedNow = useRef(muted);

  const toNewest = useCallback(() => {
    following.current = true;
    setBehind(false);
    log.current?.scrollTo({ top: log.current.scrollHeight });
  }, []);

  useEffect(() => {
    handlers.current = { me, nameOf, onReconnecting, onMembersChanged, onDeparted, account };
  }, [me, nameOf, onReconnecting, onMembersChanged, onDeparted, account]);

  useEffect(() => {
    mutedNow.current = muted;
  }, [muted]);

  useEffect(() => {
    if (countingArrivals.current) {
      noteArrived?.(
        arrivedFromOthers(messages, newest.current, me).filter(
          (message) => !mutedNow.current.has(message.memberId),
        ),
      );
    }
    countingArrivals.current = historyLoaded;
    const arrived = messages.at(-1);
    const isNew = arrived !== undefined && arrived.id !== newest.current;
    newest.current = arrived?.id;
    if (following.current || (isNew && arrived.memberId === me)) toNewest();
    else if (isNew && !mutedNow.current.has(arrived.memberId)) setBehind(true);
  }, [messages, historyLoaded, me, noteArrived, toNewest]);

  useEffect(() => {
    const list = log.current;
    if (!list) return;
    const resized = new ResizeObserver(() => {
      if (following.current) toNewest();
    });
    resized.observe(list);
    return () => resized.disconnect();
  }, [toNewest]);

  useEffect(() => {
    const api = roomChatApi();
    let socket: RoomSocket | undefined;
    let closed = false;
    let connectedOnce = false;
    let caughtUpTo: string | undefined;
    const take = (incoming: ChatMessage[]) => {
      for (const { id } of incoming) {
        if (caughtUpTo === undefined || id > caughtUpTo) caughtUpTo = id;
      }
      setMessages((held) => mergeMessages(held, incoming));
    };
    const catchUp = () => messagesSince(api, code, caughtUpTo).then(take, () => undefined);
    messagesSince(api, code, undefined).then(
      (history) => {
        take(history);
        setHistoryLoaded(true);
      },
      () => setHistoryLoaded(true),
    );
    const ticketApi = {
      getRealtimeTicket: (room: string) =>
        api.getRealtimeTicket(room).catch((error: unknown) => {
          handlers.current.onMembersChanged();
          throw error;
        }),
    };
    openRoomSocket(ticketApi, code, {
      onConnect: () => {
        if (connectedOnce) link.deliver({ connection: 'back' });
        connectedOnce = true;
        handlers.current.onReconnecting(false);
        handlers.current.onMembersChanged();
        void catchUp();
        handlers.current.account?.onConnect();
      },
      onUserEvent: (event) => handlers.current.account?.onEvent(event),
      onDisconnect: () => {
        if (closed) return;
        if (connectedOnce) {
          link.deliver({ connection: 'lost' });
          handlers.current.onMembersChanged();
        }
        handlers.current.onReconnecting(true);
      },
      onSignal: (signal) => link.deliver({ signal }),
      onEvent: (event) => {
        link.deliver({ event });
        if (event.type === 'message') {
          const { memberId, chatName } = event.message;
          const known = handlers.current.nameOf(memberId);
          if (known !== undefined && known !== chatName) handlers.current.onMembersChanged();
          return take([event.message]);
        }
        if (event.type === 'message-hidden') {
          return setMessages((held) => held.filter((message) => message.id !== event.messageId));
        }
        if (event.type === 'messages-erased') {
          return setMessages((held) => held.filter(({ memberId }) => memberId !== event.memberId));
        }
        const { me: self, onMembersChanged: refresh, onDeparted: depart } = handlers.current;
        if (
          (event.type === 'member-left' || event.type === 'member-removed') &&
          event.memberId === self
        ) {
          return depart(event.type);
        }
        refresh();
      },
    }).then(
      (opened) => {
        if (closed) return opened.close();
        socket = opened;
        link.attach(opened.sendSignal);
      },
      () => handlers.current.onReconnecting(true),
    );
    return () => {
      closed = true;
      link.attach(undefined);
      socket?.close();
    };
  }, [code, link]);

  return (
    <>
      <div
        ref={log}
        role="log"
        aria-live="off"
        aria-label="Messages"
        onScroll={({ currentTarget: { scrollHeight, scrollTop, clientHeight } }) => {
          following.current = scrollHeight - scrollTop - clientHeight < nearNewestPx;
          if (following.current) setBehind(false);
        }}
        className="flex max-h-96 min-h-40 flex-col gap-2.5 overflow-y-auto overscroll-contain in-data-sheet:max-h-none in-data-sheet:min-h-0 in-data-sheet:flex-1 in-data-sheet:*:first:mt-auto"
      >
        {shown.length === 0 ? (
          <p className="text-sm font-bold text-soft">No messages yet. Say hi to your friends.</p>
        ) : (
          shown.map((message, index) => (
            <ChatLine
              key={message.id}
              sameSender={shown[index - 1]?.memberId === message.memberId}
              message={message}
              mine={message.memberId === me}
              selected={selected === message.id}
              onSelect={(select) => setSelected(select ? message.id : undefined)}
              onReport={() => {
                setSelected(undefined);
                onReport(message);
              }}
            />
          ))
        )}
      </div>
      {behind ? (
        <span className="-mt-1 flex-none justify-self-center in-data-sheet:self-center">
          <Button variant="outline" size="sm" onClick={toNewest}>
            <ArrowDown size={18} strokeWidth={2.5} aria-hidden="true" />
            New messages
          </Button>
        </span>
      ) : null}
      <Composer
        code={code}
        onSent={(message) => setMessages((held) => mergeMessages(held, [message]))}
      />
    </>
  );
}

function ChatLine({
  message,
  sameSender,
  mine,
  selected,
  onSelect,
  onReport,
}: {
  message: ChatMessage;
  sameSender: boolean;
  mine: boolean;
  selected: boolean;
  onSelect: (selected: boolean) => void;
  onReport: () => void;
}) {
  const actionsId = useId();
  return (
    <div className={`max-w-[85%] ${mine ? 'self-end' : 'self-start'}`}>
      <p
        className={
          sameSender
            ? 'sr-only'
            : `mx-1 mb-0.5 font-display text-xs font-semibold text-soft ${mine ? 'text-right' : ''}`
        }
      >
        {message.chatName}
      </p>
      {mine ? (
        <p className={bubbleClassName(true)}>{message.body}</p>
      ) : (
        <>
          <button
            type="button"
            aria-expanded={selected}
            aria-controls={actionsId}
            onClick={() => onSelect(!selected)}
            className={`block text-left ${bubbleClassName(false)} ${selected ? 'border-ink' : ''}`}
          >
            {message.body}
          </button>
          <span id={actionsId} hidden={!selected} className="mt-1 ml-1 flex flex-wrap gap-1.5">
            <Button variant="outline" size="sm" onClick={onReport}>
              <Flag size={18} strokeWidth={2.5} aria-hidden="true" />
              Report
              <span className="sr-only"> {message.chatName}&apos;s message</span>
            </Button>
            <Button variant="outline" size="sm" onClick={() => onSelect(false)}>
              Cancel
            </Button>
          </span>
        </>
      )}
    </div>
  );
}

const refusals: Record<string, string> = {
  link: "Not sent: links can't be shared in rooms. Take the link out and send again.",
  contact:
    "Not sent: email addresses and phone numbers can't be shared in rooms. Take them out and send again.",
  image: "Not sent: pictures can't be shared in rooms. Only text goes through.",
};
const slowDown = 'Slow down a little. You can send again in a few seconds.';
const messageWindowMs = 10_000;
const longestMessage = 500;
const countFrom = 450;

type Notice = { tone: 'refused' | 'slow'; text: string };

function lengthLine(length: number): string {
  if (length < longestMessage) return `${length} of ${longestMessage} letters`;
  const over = length - longestMessage;
  return over === 0
    ? `That is the longest a message can be: ${longestMessage} letters.`
    : `${over} ${over === 1 ? 'letter' : 'letters'} too long. A message can be ${longestMessage}.`;
}

function noticeFor(error: unknown): Notice {
  if (error instanceof ApiError && error.code === 'RATE_LIMITED') {
    return { tone: 'slow', text: slowDown };
  }
  const reason = error instanceof ApiError ? error.details[0]?.message : undefined;
  return {
    tone: 'refused',
    text: (reason === undefined ? undefined : refusals[reason]) ?? "Couldn't send that. Try again.",
  };
}

function Composer({ code, onSent }: { code: string; onSent: (message: ChatMessage) => void }) {
  const id = useId();
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [notice, setNotice] = useState<Notice>();
  const field = useRef<HTMLInputElement>(null);
  const returning = useRef<string>(undefined);

  useEffect(() => {
    if (returning.current !== undefined && draft.startsWith(returning.current)) {
      returning.current = undefined;
    }
  }, [draft]);
  const inDrawer = useChatSurface()?.inDrawer;

  useEffect(() => {
    if (inDrawer && (document.activeElement ?? document.body) === document.body) {
      field.current?.focus();
    }
  }, [inDrawer]);

  useEffect(() => {
    if (notice?.tone !== 'slow') return;
    const wait = setTimeout(() => setNotice(undefined), messageWindowMs);
    return () => clearTimeout(wait);
  }, [notice]);

  const send = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSending(true);
    setNotice(undefined);
    setDraft('');
    try {
      onSent(await roomChatApi().sendMessage(code, draft.trim()));
    } catch (error) {
      returning.current = draft;
      setDraft((typed) => withReturned(typed, draft));
      setNotice(noticeFor(error));
    } finally {
      setSending(false);
      if (document.activeElement === document.body) field.current?.focus();
    }
  };

  return (
    <div className="grid flex-none gap-2 border-t-line border-skeleton pt-3 in-data-sheet:pt-2.5">
      <form onSubmit={send} className="flex gap-2">
        <label htmlFor={id} className="sr-only">
          Message your friends
        </label>
        <input
          ref={field}
          id={id}
          value={draft}
          onChange={({ target: { value } }) =>
            setDraft(returning.current ? withReturned(value, returning.current) : value)
          }
          maxLength={longestMessage}
          autoComplete="off"
          placeholder="Message"
          className={`${fieldClassName} min-w-0 flex-1`}
        />
        <Button
          variant="ink"
          size="lg"
          type="submit"
          aria-label="Send"
          disabled={
            sending ||
            draft.trim() === '' ||
            draft.length > longestMessage ||
            notice?.tone === 'slow'
          }
        >
          <SendHorizontal size={20} strokeWidth={2.5} aria-hidden="true" />
        </Button>
      </form>
      {draft.length >= countFrom ? (
        <p role="status" className="text-sm font-bold text-soft">
          {lengthLine(draft.length)}
        </p>
      ) : null}
      {notice ? <ChatNotice tone={notice.tone}>{notice.text}</ChatNotice> : null}
    </div>
  );
}
