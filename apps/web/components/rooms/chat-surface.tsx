'use client';

import type { ChatMessage } from '@wgp/api-contract/room-chat';
import { MessageCircle, Mic, MicOff } from 'lucide-react';
import {
  createContext,
  type CSSProperties,
  type MouseEvent,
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
import { Button, buttonClassName } from '../ui/button';
import { Icon } from '../ui/icon';

type Placement = 'column' | 'drawer' | 'fullscreen';
type Unread = { count: number; newest?: ChatMessage };

export type VoiceControl = { micOff: boolean; toggleMic: () => void };

type ChatSurface = {
  inDrawer: boolean;
  closeControl: ReactNode;
  noteArrived: (messages: ChatMessage[]) => void;
  announce: (text: string) => void;
  openChat: () => void;
  showVoice: (control: VoiceControl | undefined) => void;
};

const ChatSurfaceContext = createContext<ChatSurface | null>(null);

export function useChatSurface(): ChatSurface | null {
  return use(ChatSurfaceContext);
}

const wideQuery = '(min-width: 1024px)';
const besideQueries = {
  fullscreen: '(min-width: 640px), (min-width: 480px) and (max-height: 500px)',
  drawer: '(min-width: 480px) and (max-height: 500px)',
};
const besideWidth = 'min(22.5rem, 56vw)';
const touchQuery = '(pointer: coarse)';
const burstQuietMs = 1500;
const roomUnderStagePx = 280;
const sheetShare = 0.6;
const sheetMinPx = 360;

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

function sheetHeight(visible: number, underStage: number): number {
  if (underStage >= roomUnderStagePx) return underStage;
  return Math.max(Math.min(visible, sheetMinPx), visible * sheetShare);
}

function useSheetBox(
  stage: RefObject<HTMLDivElement | null>,
  placement: Placement,
  open: boolean,
): CSSProperties | undefined {
  const active = open && placement !== 'column';
  const [box, setBox] = useState<CSSProperties>();

  useEffect(() => {
    if (!open || placement === 'column') return;
    const viewport = window.visualViewport;
    const place = () => {
      const visible = viewport?.height ?? window.innerHeight;
      const visibleBottom = (viewport?.offsetTop ?? 0) + visible;
      const fullscreen = placement === 'fullscreen';
      const stageBottom = Math.max(stage.current?.getBoundingClientRect().bottom ?? 0, 0);
      const beside = matchMedia(besideQueries[placement]).matches;
      const underStage = fullscreen || stageBottom === 0 ? 0 : visibleBottom - stageBottom;
      const height = beside ? visible : sheetHeight(visible, underStage);
      setBox({
        top: visibleBottom - height,
        height,
        width: beside ? besideWidth : undefined,
      });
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
  }, [open, placement, stage]);

  return active ? box : undefined;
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

export function ChatSurface({
  status,
  news,
  children,
}: {
  status?: string;
  news?: string;
  children: ReactNode;
}) {
  const { stage, fullscreen, fullscreenTools, fullscreenBadge } = useGameSession();
  const wide = useWide();
  const placement: Placement = fullscreen !== 'off' ? 'fullscreen' : wide ? 'column' : 'drawer';
  const [openIn, setOpenIn] = useState<Placement>();
  const open = placement === 'column' || openIn === placement;
  const [unread, setUnread] = useState<Unread>({ count: 0 });
  const [announcement, setAnnouncement] = useState({ text: '', key: 0 });
  const shown = useRef(open);
  const burst = useRef<ChatMessage[]>([]);
  const burstTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const opener = useRef<HTMLElement | null>(null);
  const drawer = useRef<HTMLDivElement>(null);
  const tapped = useRef(false);
  const drawerId = useId();
  const unreadId = useId();
  const sheetBox = useSheetBox(stage, placement, open);
  const [voice, showVoice] = useState<VoiceControl>();
  const [readNews, setReadNews] = useState<string>();

  useEffect(() => {
    shown.current = open;
  }, [open]);

  useEffect(() => () => clearTimeout(burstTimer.current), []);

  useEffect(() => {
    if (!open || placement === 'column') return;
    const box = drawer.current;
    if (tapped.current) return box?.focus();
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

  const announce = useCallback((text: string) => {
    setAnnouncement((held) => ({ text, key: held.key + 1 }));
  }, []);

  const openChat = (event?: MouseEvent) => {
    tapped.current = event !== undefined && event.detail > 0 && matchMedia(touchQuery).matches;
    opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setOpenIn(placement);
    setUnread({ count: 0 });
  };

  const closeChat = () => {
    setOpenIn(undefined);
    setReadNews(news);
    opener.current?.focus({ preventScroll: true });
  };

  const closeOnEscape = useEffectEvent((event: KeyboardEvent) => {
    const target = event.target instanceof Node ? event.target : null;
    if (event.key !== 'Escape' || drawer.current?.querySelector('[data-confirm]')) return;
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
      value={{
        inDrawer: placement !== 'column',
        closeControl,
        noteArrived,
        announce,
        openChat: () => {
          if (!open) openChat();
        },
        showVoice,
      }}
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
              {status ??
                (unread.newest
                  ? `${unread.newest.chatName}: ${unread.newest.body}`
                  : ((news === readNews ? undefined : news) ?? 'Tap to open'))}
            </span>
            <UnreadBadge count={unread.count} />
          </button>
        </div>
      ) : null}
      {placement === 'fullscreen' && fullscreenTools
        ? createPortal(
            <span role="group" aria-label="Room" className="inline-flex gap-2">
              {voice ? (
                <button
                  type="button"
                  aria-pressed={voice.micOff}
                  onClick={voice.toggleMic}
                  className={`${buttonClassName({ variant: 'ink' })} px-4! aria-pressed:bg-white aria-pressed:text-on-brand`}
                >
                  {voice.micOff ? (
                    <MicOff size={20} strokeWidth={2.5} aria-hidden="true" />
                  ) : (
                    <>
                      <span
                        aria-hidden="true"
                        className="size-2.5 flex-none rounded-full bg-safe"
                      />
                      <Mic size={20} strokeWidth={2.5} aria-hidden="true" />
                    </>
                  )}
                  Mic off
                </button>
              ) : null}
              <Button variant="ink" {...toggle}>
                <MessageCircle size={20} strokeWidth={2.5} aria-hidden="true" />
                Chat
                <UnreadBadge count={unread.count} />
              </Button>
            </span>,
            fullscreenTools,
          )
        : null}
      {placement === 'fullscreen' && fullscreenBadge
        ? createPortal(
            <>
              {voice && !voice.micOff ? (
                <span className="size-2.5 flex-none rounded-full bg-safe" />
              ) : null}
              <UnreadBadge count={unread.count} />
            </>,
            fullscreenBadge,
          )
        : null}
      <div
        ref={drawer}
        id={drawerId}
        role={placement === 'column' ? undefined : 'dialog'}
        aria-modal={placement === 'column' ? undefined : false}
        aria-label={placement === 'column' ? undefined : 'Room chat'}
        tabIndex={placement === 'column' ? undefined : -1}
        hidden={!open}
        style={sheetBox}
        className={
          placement === 'drawer'
            ? 'fixed right-0 bottom-0 z-40 w-full outline-none [container-type:size] motion-safe:animate-sheet-up'
            : placement === 'fullscreen'
              ? 'fixed right-0 bottom-0 z-60 w-full outline-none [container-type:size] motion-safe:animate-sheet-up'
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
