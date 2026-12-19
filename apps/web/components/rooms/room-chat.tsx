'use client';

import type { ChatMessage } from '@wgp/api-contract/room-chat';
import { SendHorizontal } from 'lucide-react';
import { type FormEvent, useEffect, useId, useRef, useState } from 'react';
import { mergeMessages, messagesSince } from '../../lib/chat-messages';
import { roomChatApi } from '../../lib/room-chat-api';
import { openRoomSocket } from '../../lib/room-socket';
import { Button } from '../ui/button';
import { fieldClassName } from '../ui/field';

export type Departure = 'member-left' | 'member-removed';

export function RoomChat({
  code,
  me,
  muted,
  onMembersChanged,
  onDeparted,
}: {
  code: string;
  me: string | undefined;
  muted: ReadonlySet<string>;
  onMembersChanged: () => void;
  onDeparted: (how: Departure) => void;
}) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [reconnecting, setReconnecting] = useState(false);
  const newest = useRef<string>(undefined);
  const handlers = useRef({ me, onMembersChanged, onDeparted });
  const log = useRef<HTMLDivElement>(null);
  const shown = messages.filter((message) => !muted.has(message.memberId));

  useEffect(() => {
    handlers.current = { me, onMembersChanged, onDeparted };
  }, [me, onMembersChanged, onDeparted]);

  useEffect(() => {
    newest.current = messages.at(-1)?.id;
    log.current?.scrollTo({ top: log.current.scrollHeight });
  }, [messages]);

  useEffect(() => {
    const api = roomChatApi();
    let close: (() => void) | undefined;
    let closed = false;
    let connectedOnce = false;
    const take = (incoming: ChatMessage[]) => setMessages((held) => mergeMessages(held, incoming));
    const catchUp = () => messagesSince(api, code, newest.current).then(take, () => undefined);
    void catchUp();
    openRoomSocket(api, code, {
      onConnect: () => {
        connectedOnce = true;
        setReconnecting(false);
        void catchUp();
      },
      onDisconnect: () => setReconnecting(connectedOnce),
      onEvent: (event) => {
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
      (opened) => (closed ? opened() : (close = opened)),
      () => setReconnecting(true),
    );
    return () => {
      closed = true;
      close?.();
    };
  }, [code]);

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

function Composer({ code, onSent }: { code: string; onSent: (message: ChatMessage) => void }) {
  const id = useId();
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [failure, setFailure] = useState<string>();

  const send = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSending(true);
    setFailure(undefined);
    try {
      onSent(await roomChatApi().sendMessage(code, draft.trim()));
      setDraft('');
    } catch {
      setFailure("Couldn't send that. Try again.");
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="grid gap-2 border-t-line border-skeleton pt-3">
      <form onSubmit={send} className="flex gap-2">
        <label htmlFor={id} className="sr-only">
          Message your friends
        </label>
        <input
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
          disabled={sending || draft.trim() === ''}
        >
          <SendHorizontal size={20} strokeWidth={2.5} aria-hidden="true" />
        </Button>
      </form>
      {failure ? (
        <p role="alert" className="text-sm font-bold">
          {failure}
        </p>
      ) : null}
    </div>
  );
}
