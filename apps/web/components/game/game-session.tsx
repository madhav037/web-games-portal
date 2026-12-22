'use client';

import {
  createContext,
  type ReactNode,
  use,
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';

type Fullscreen = 'off' | 'native' | 'page' | 'viewport';

type GameSession = {
  stage: React.RefObject<HTMLDivElement | null>;
  landscape: boolean;
  fullscreen: Fullscreen;
  enterFullscreen: () => void;
  exitFullscreen: () => void;
  onFullscreenExit: React.RefObject<(() => void) | null>;
  fullscreenTools: HTMLElement | null;
  setFullscreenTools: (element: HTMLElement | null) => void;
  fullscreenBadge: HTMLElement | null;
  setFullscreenBadge: (element: HTMLElement | null) => void;
};

const GameSessionContext = createContext<GameSession | null>(null);

export function useGameSession(): GameSession {
  const session = use(GameSessionContext);
  if (!session) throw new Error('useGameSession needs a GameSessionProvider');
  return session;
}

export function GameSessionProvider({
  landscape,
  wholePageFullscreen = false,
  children,
}: {
  landscape: boolean;
  wholePageFullscreen?: boolean;
  children: ReactNode;
}) {
  const stage = useRef<HTMLDivElement>(null);
  const onFullscreenExit = useRef<(() => void) | null>(null);
  const [fullscreen, setFullscreen] = useState<Fullscreen>('off');
  const [fullscreenTools, setFullscreenTools] = useState<HTMLElement | null>(null);
  const [fullscreenBadge, setFullscreenBadge] = useState<HTMLElement | null>(null);

  const leave = useCallback(() => {
    setFullscreen('off');
    onFullscreenExit.current?.();
  }, []);

  const enterFullscreen = useCallback(() => {
    const element = wholePageFullscreen ? document.documentElement : stage.current;
    if (!element) return;
    if (!document.fullscreenEnabled || !element.requestFullscreen) {
      setFullscreen('viewport');
      return;
    }
    element
      .requestFullscreen({ navigationUI: 'hide' })
      .then(() => {
        setFullscreen(wholePageFullscreen ? 'page' : 'native');
        if (landscape) lockLandscape();
      })
      .catch(() => setFullscreen('viewport'));
  }, [landscape, wholePageFullscreen]);

  const exitFullscreen = useCallback(() => {
    if (document.fullscreenElement) {
      void document.exitFullscreen();
      return;
    }
    leave();
  }, [leave]);

  useEffect(() => {
    const syncNative = () => {
      if (!document.fullscreenElement) leave();
    };
    document.addEventListener('fullscreenchange', syncNative);
    return () => document.removeEventListener('fullscreenchange', syncNative);
  }, [leave]);

  useEffect(() => {
    if (fullscreen !== 'viewport' && fullscreen !== 'page') return;
    const exitOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') leave();
    };
    if (fullscreen === 'viewport') document.addEventListener('keydown', exitOnEscape);
    document.documentElement.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', exitOnEscape);
      document.documentElement.style.overflow = '';
    };
  }, [fullscreen, leave]);

  return (
    <GameSessionContext
      value={{
        stage,
        landscape,
        fullscreen,
        enterFullscreen,
        exitFullscreen,
        onFullscreenExit,
        fullscreenTools,
        setFullscreenTools,
        fullscreenBadge,
        setFullscreenBadge,
      }}
    >
      {children}
    </GameSessionContext>
  );
}

function lockLandscape(): void {
  const orientation = screen.orientation as ScreenOrientation & {
    lock?: (orientation: 'landscape') => Promise<void>;
  };
  orientation.lock?.('landscape').catch(() => undefined);
}
