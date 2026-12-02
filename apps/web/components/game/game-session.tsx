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

type Fullscreen = 'off' | 'native' | 'viewport';

type GameSession = {
  stage: React.RefObject<HTMLDivElement | null>;
  landscape: boolean;
  fullscreen: Fullscreen;
  enterFullscreen: () => void;
  exitFullscreen: () => void;
  onFullscreenExit: React.RefObject<(() => void) | null>;
};

const GameSessionContext = createContext<GameSession | null>(null);

export function useGameSession(): GameSession {
  const session = use(GameSessionContext);
  if (!session) throw new Error('useGameSession needs a GameSessionProvider');
  return session;
}

export function GameSessionProvider({
  landscape,
  children,
}: {
  landscape: boolean;
  children: ReactNode;
}) {
  const stage = useRef<HTMLDivElement>(null);
  const onFullscreenExit = useRef<(() => void) | null>(null);
  const [fullscreen, setFullscreen] = useState<Fullscreen>('off');

  const leave = useCallback(() => {
    setFullscreen('off');
    onFullscreenExit.current?.();
  }, []);

  const enterFullscreen = useCallback(() => {
    const element = stage.current;
    if (!element) return;
    if (!document.fullscreenEnabled || !element.requestFullscreen) {
      setFullscreen('viewport');
      return;
    }
    element
      .requestFullscreen({ navigationUI: 'hide' })
      .then(() => {
        setFullscreen('native');
        if (landscape) lockLandscape();
      })
      .catch(() => setFullscreen('viewport'));
  }, [landscape]);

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
    if (fullscreen !== 'viewport') return;
    const exitOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') leave();
    };
    document.addEventListener('keydown', exitOnEscape);
    document.documentElement.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', exitOnEscape);
      document.documentElement.style.overflow = '';
    };
  }, [fullscreen, leave]);

  return (
    <GameSessionContext
      value={{ stage, landscape, fullscreen, enterFullscreen, exitFullscreen, onFullscreenExit }}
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
