'use client';

import type { ChatMessage } from '@wgp/api-contract/room-chat';
import { MessageCircle, Mic, MicOff } from 'lucide-react';
import {
  createContext,
  type CSSProperties,
  type ReactNode,
  type RefObject,
  use,
  useCallback,
  useEffect,
  useEffectEvent,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import { createPortal } from 'react-dom';
import { announcementFor } from '../../lib/chat-messages';
import { useGameSession } from '../game/game-session';
import { Button } from '../ui/button';
import { Icon } from '../ui/icon';

type Placement = 'column' | 'drawer' | 'fullscreen';

export type VoiceControl =
  | { state: 'join'; join: () => void }
  | { state: 'full' }
  | { state: 'in'; micOff: boolean; toggleMic: () => void };

type ChatSurface = {
  inDrawer: boolean;
  closeControl: ReactNode;
  noteArrived: (messages: ChatMessage[]) => void;
  showVoice: (control: VoiceControl | undefined) => void;
};

const ChatSurfaceContext = createContext<ChatSurface | null>(null);

export function useChatSurface(): ChatSurface | null {
  return use(ChatSurfaceContext);
}

const wideQuery = '(min-width: 1024px)';
const burstQuietMs = 1500;
const keyboardFallbackPx = 280;

function subscribeWide(onChange: () => void): () => void {
  const query = matchMedia(wideQuery);
  query.addEventListener('change', onChange);
  return () => query.removeEventListener('change', onChange);
}

function useWide(): boolean {
  return useSyncExternalStore(
    subscribeWide,
    () => matchMedia(wideQuery).matches,
    () => true,
  );
}

function useUnderStage(
  stage: RefObject<HTMLDivElement | null>,
  active: boolean,
): CSSProperties | undefined {
  const [box, setBox] = useState<CSSProperties>();

  useEffect(() => {
    if (!active) return;
    const viewport = window.visualViewport;
    const place = () => {
      const visibleBottom = (viewport?.offsetTop ?? 0) + (viewport?.height ?? window.innerHeight);
      const stageBottom = Math.max(stage.current?.getBoundingClientRect().bottom ?? 0, 0);
      const top = visibleBottom - stageBottom < keyboardFallbackPx ? 0 : stageBottom;
      setBox({ top, height: visibleBottom - top });
    };
    const frame = requestAnimationFrame(place);
    window.addEventListener('scroll', place, { passive: true });
    window.addEventListener('resize', place);
    viewport?.addEventListener('resize', place);
    viewport?.addEventListener('scroll', place);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', place);
      window.removeEventListener('resize', place);
      viewport?.removeEventListener('resize', place);
      viewport?.removeEventListener('scroll', place);
    };
  }, [active, stage]);

  return box;
}

function LiveDot() {
  return <span aria-hidden="true" className="size-2.5 flex-none rounded-full bg-safe" />;
}

function DockVoice({ control, onJoin }: { control: VoiceControl; onJoin: () => void }) {
  const className =
    'my-1.5 mr-2.5 inline-flex min-h-11 flex-none items-center gap-1.5 rounded-full border-line border-white px-3.5 font-display font-bold whitespace-nowrap text-white disabled:opacity-60 md:mr-1.5';
  if (control.state === 'in') {
    return (
      <button
        type="button"
        aria-pressed={control.micOff}
        onClick={control.toggleMic}
        className={`${className} ${control.micOff ? '' : 'bg-white text-on-brand'}`}
      >
        {control.micOff ? null : <LiveDot />}
        {control.micOff ? (
          <MicOff size={18} strokeWidth={2.5} aria-hidden="true" />
        ) : (
          <Mic size={18} strokeWidth={2.5} aria-hidden="true" />
        )}
        Mic off
      </button>
    );
  }
  return (
    <button
      type="button"
      disabled={control.state === 'full'}
      onClick={onJoin}
      className={className}
    >
      <Mic size={18} strokeWidth={2.5} aria-hidden="true" />
      {control.state === 'full' ? 'Voice full' : 'Join voice'}
    </button>
  );
}

function UnreadBadge({ count }: { count: number }) {
  return count > 0 ? (
    <span
      aria-hidden="true"
      className="rounded-sm sun-surface px-2 font-sans text-sm font-extrabold text-on-brand"
    >
      {count}
    </span>
  ) : null;
}

export function ChatSurface({ children }: { children: ReactNode }) {
  const { stage, fullscreen, fullscreenTools } = useGameSession();
  const wide = useWide();
  const placement: Placement = fullscreen !== 'off' ? 'fullscreen' : wide ? 'column' : 'drawer';
  const [openIn, setOpenIn] = useState<Placement>();
  const open = placement === 'column' || openIn === placement;
  const [unread, setUnread] = useState<{ count: number; newest?: ChatMessage }>({ count: 0 });
  const [announcement, setAnnouncement] = useState({ text: '', key: 0 });
  const shown = useRef(open);
  const burst = useRef<ChatMessage[]>([]);
  const burstTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const opener = useRef<HTMLElement | null>(null);
  const drawer = useRef<HTMLDivElement>(null);
  const drawerId = useId();
  const unreadId = useId();
  const underStage = useUnderStage(stage, placement === 'drawer' && open);
  const [voice, showVoice] = useState<VoiceControl>();

  useEffect(() => {
    shown.current = open;
  }, [open]);

  useEffect(() => () => clearTimeout(burstTimer.current), []);

  useEffect(() => {
    if (!open || placement === 'column') return;
    const box = drawer.current;
    (box?.querySelector<HTMLElement>('input, textarea') ?? box?.querySelector('button'))?.focus();
  }, [open, placement]);

  const noteArrived = useCallback((messages: ChatMessage[]) => {
    if (messages.length === 0) return;
    burst.current.push(...messages);
    clearTimeout(burstTimer.current);
    burstTimer.current = setTimeout(() => {
      const text = announcementFor(burst.current);
      burst.current = [];
      setAnnouncement((held) => ({ text, key: held.key + 1 }));
    }, burstQuietMs);
    if (!shown.current) {
      setUnread((held) => ({ count: held.count + messages.length, newest: messages.at(-1) }));
    }
  }, []);

  const openChat = () => {
    opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setOpenIn(placement);
    setUnread({ count: 0 });
  };

  const closeChat = () => {
    setOpenIn(undefined);
    opener.current?.focus();
  };

  const closeOnEscape = useEffectEvent((event: KeyboardEvent) => {
    const target = event.target instanceof Node ? event.target : null;
    if (event.key !== 'Escape') return;
    if (target !== document.body && !drawer.current?.contains(target)) return;
    event.stopPropagation();
    closeChat();
  });

  useEffect(() => {
    if (!open || placement === 'column') return;
    document.addEventListener('keydown', closeOnEscape, true);
    return () => document.removeEventListener('keydown', closeOnEscape, true);
  }, [open, placement]);

  const toggle = {
    'aria-expanded': open,
    'aria-controls': drawerId,
    'aria-describedby': unread.count > 0 ? unreadId : undefined,
    onClick: open ? closeChat : openChat,
  };

  const closeControl =
    placement === 'column' ? null : (
      <Button variant="icon" aria-label="Close room chat" onClick={closeChat}>
        <Icon name="close" size={22} />
      </Button>
    );

  return (
    <ChatSurfaceContext
      value={{ inDrawer: placement !== 'column', closeControl, noteArrived, showVoice }}
    >
      {placement === 'drawer' ? (
        <div className="flex items-stretch bg-bar text-white max-md:-mx-4 max-md:w-[calc(100%+2rem)] md:mt-2.5 md:rounded-lg">
          <button
            type="button"
            {...toggle}
            className="flex min-h-13 min-w-0 flex-1 items-center gap-2.5 px-4 text-left font-display font-bold"
          >
            <MessageCircle size={22} strokeWidth={2.5} aria-hidden="true" className="flex-none" />
            <span>Room chat</span>
            <span
              aria-hidden="true"
              className="min-w-0 flex-1 truncate font-sans text-sm opacity-85"
            >
              {unread.newest ? `${unread.newest.chatName}: ${unread.newest.body}` : 'Tap to open'}
            </span>
            <UnreadBadge count={unread.count} />
          </button>
          {voice ? (
            <DockVoice
              control={voice}
              onJoin={() => {
                if (voice.state !== 'join') return;
                openChat();
                voice.join();
              }}
            />
          ) : null}
        </div>
      ) : null}
      {placement === 'fullscreen' && fullscreenTools
        ? createPortal(
            <span role="group" aria-label="Room" className="inline-flex">
              <Button
                variant="ink"
                segment={voice?.state === 'in' ? 'start' : undefined}
                {...toggle}
              >
                <MessageCircle size={20} strokeWidth={2.5} aria-hidden="true" />
                Chat
                <UnreadBadge count={unread.count} />
              </Button>
              {voice?.state === 'in' ? (
                <Button
                  variant="ink"
                  segment="end"
                  aria-pressed={voice.micOff}
                  onClick={voice.toggleMic}
                >
                  {voice.micOff ? null : <LiveDot />}
                  {voice.micOff ? (
                    <MicOff size={20} strokeWidth={2.5} aria-hidden="true" />
                  ) : (
                    <Mic size={20} strokeWidth={2.5} aria-hidden="true" />
                  )}
                  Mic off
                </Button>
              ) : null}
            </span>,
            fullscreenTools,
          )
        : null}
      <div
        ref={drawer}
        id={drawerId}
        role={placement === 'column' ? undefined : 'dialog'}
        aria-modal={placement === 'column' ? undefined : false}
        aria-label={placement === 'column' ? undefined : 'Room chat'}
        hidden={!open}
        style={placement === 'drawer' ? underStage : undefined}
        className={
          placement === 'drawer'
            ? 'fixed inset-x-0 bottom-0 z-40 motion-safe:animate-sheet-up'
            : placement === 'fullscreen'
              ? 'fixed inset-y-0 right-0 z-60 w-[min(22.5rem,100%)] motion-safe:animate-sheet-up'
              : undefined
        }
      >
        {children}
      </div>
      <span id={unreadId} hidden>
        {unread.count} new {unread.count === 1 ? 'message' : 'messages'}
      </span>
      <p aria-live="polite" className="sr-only">
        <span key={announcement.key}>{announcement.text}</span>
      </p>
    </ChatSurfaceContext>
  );
}
