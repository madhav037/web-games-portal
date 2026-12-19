'use client';

import { ApiError } from '@wgp/api-contract/api-error';
import type { ChatMessage } from '@wgp/api-contract/room-chat';
import { Clock, SendHorizontal, TriangleAlert } from 'lucide-react';
import { type FormEvent, useEffect, useId, useRef, useState } from 'react';
import { arrivedFromOthers, mergeMessages, messagesSince } from '../../lib/chat-messages';
import { roomChatApi } from '../../lib/room-chat-api';
import type { RoomLink } from '../../lib/room-link';
import { openRoomSocket, type RoomSocket } from '../../lib/room-socket';
import { Button } from '../ui/button';
import { fieldClassName } from '../ui/field';
import { useChatSurface } from './chat-surface';

export type Departure = 'member-left' | 'member-removed';

export function RoomChat({
  code,
  me,
  muted,
  link,
  onMembersChanged,
  onDeparted,
}: {
  code: string;
  me: string | undefined;
  link: RoomLink;
  muted: ReadonlySet<string>;
  onMembersChanged: () => void;
  onDeparted: (how: Departure) => void;
}) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [reconnecting, setReconnecting] = useState(false);
  const newest = useRef<string>(undefined);
  const handlers = useRef({ me, onMembersChanged, onDeparted });
  const log = useRef<HTMLDivElement>(null);
  const [historyLoaded, setHistoryLoaded] = useState(false);
  const countingArrivals = useRef(false);
  const noteArrived = useChatSurface()?.noteArrived;
  const shown = messages.filter((message) => !muted.has(message.memberId));
  const mutedNow = useRef(muted);

  useEffect(() => {
    handlers.current = { me, onMembersChanged, onDeparted };
  }, [me, onMembersChanged, onDeparted]);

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
    newest.current = messages.at(-1)?.id;
    log.current?.scrollTo({ top: log.current.scrollHeight });
  }, [messages, historyLoaded, me, noteArrived]);

  useEffect(() => {
    const api = roomChatApi();
    let socket: RoomSocket | undefined;
    let closed = false;
    let connectedOnce = false;
    const take = (incoming: ChatMessage[]) => setMessages((held) => mergeMessages(held, incoming));
    const catchUp = () => messagesSince(api, code, newest.current).then(take, () => undefined);
    messagesSince(api, code, undefined).then(
      (history) => {
        take(history);
        setHistoryLoaded(true);
      },
      () => setHistoryLoaded(true),
    );
    openRoomSocket(api, code, {
      onConnect: () => {
        connectedOnce = true;
        setReconnecting(false);
        void catchUp();
      },
      onDisconnect: () => setReconnecting(connectedOnce),
      onSignal: (signal) => link.deliver({ signal }),
      onEvent: (event) => {
        link.deliver({ event });
        if (event.type === 'message') return take([event.message]);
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
      () => setReconnecting(true),
    );
    return () => {
      closed = true;
      link.attach(undefined);
      socket?.close();
    };
  }, [code, link]);

  return (
    <>
      {reconnecting ? (
        <p role="status" className="rounded-md bg-skeleton px-4 py-2 text-sm font-bold">
          Reconnecting…
        </p>
      ) : null}
      <div
        ref={log}
        role="log"
        aria-live="off"
        aria-label="Messages"
        className="grid max-h-96 min-h-40 content-start gap-2.5 overflow-y-auto"
      >
        {shown.length === 0 ? (
          <p className="text-sm font-bold text-soft">No messages yet. Say hi to your friends.</p>
        ) : (
          shown.map((message) => (
            <ChatLine key={message.id} message={message} mine={message.memberId === me} />
          ))
        )}
      </div>
      <Composer
        code={code}
        onSent={(message) => setMessages((held) => mergeMessages(held, [message]))}
      />
    </>
  );
}

function ChatLine({ message, mine }: { message: ChatMessage; mine: boolean }) {
  return (
    <div className={mine ? 'max-w-[85%] justify-self-end' : 'max-w-[85%] justify-self-start'}>
      <p
        className={`mx-1 mb-0.5 font-display text-xs font-semibold text-soft ${mine ? 'text-right' : ''}`}
      >
        {message.chatName}
      </p>
      <p
        className={
          mine
            ? 'rounded-md rounded-tr-sm px-3 py-1.5 wrap-anywhere sun-surface'
            : 'rounded-md rounded-tl-sm border-line border-skeleton bg-ground px-3 py-1.5 wrap-anywhere'
        }
      >
        {message.body}
      </p>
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

type Notice = { tone: 'refused' | 'slow'; text: string };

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
    try {
      onSent(await roomChatApi().sendMessage(code, draft.trim()));
      setDraft('');
    } catch (error) {
      setNotice(noticeFor(error));
    } finally {
      setSending(false);
      if (document.activeElement === document.body) field.current?.focus();
    }
  };

  return (
    <div className="grid gap-2 border-t-line border-skeleton pt-3">
      <form onSubmit={send} className="flex gap-2">
        <label htmlFor={id} className="sr-only">
          Message your friends
        </label>
        <input
          ref={field}
          id={id}
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          maxLength={500}
          autoComplete="off"
          placeholder="Message your friends"
          className={`${fieldClassName} min-w-0 flex-1`}
        />
        <Button
          variant="ink"
          size="lg"
          type="submit"
          aria-label="Send"
          disabled={sending || draft.trim() === '' || notice?.tone === 'slow'}
        >
          <SendHorizontal size={20} strokeWidth={2.5} aria-hidden="true" />
        </Button>
      </form>
      {notice ? (
        <p
          role={notice.tone === 'slow' ? 'status' : 'alert'}
          className={`flex items-start gap-2 rounded-md border-l-heavy bg-ground px-3 py-2 text-sm font-bold ${notice.tone === 'slow' ? 'border-sun' : 'border-tomato'}`}
        >
          {notice.tone === 'slow' ? (
            <Clock size={18} aria-hidden="true" className="mt-0.5 flex-none" />
          ) : (
            <TriangleAlert size={18} aria-hidden="true" className="mt-0.5 flex-none" />
          )}
          <span>{notice.text}</span>
        </p>
      ) : null}
    </div>
  );
}
