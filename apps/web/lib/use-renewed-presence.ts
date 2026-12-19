import { useEffect } from 'react';
import { renewEveryMs } from './friend-presence';
import { friendsApi } from './friends-api';

export function useRenewedPresence({
  roomCode,
  enabled = true,
  onlyWhileVisible = false,
}: {
  roomCode?: string;
  enabled?: boolean;
  onlyWhileVisible?: boolean;
}) {
  useEffect(() => {
    if (!enabled) return;
    let timer: ReturnType<typeof setInterval> | undefined;
    const renew = () =>
      void friendsApi()
        .setPresence(roomCode)
        .catch(() => undefined);
    const stop = () => {
      clearInterval(timer);
      timer = undefined;
    };
    const follow = () => {
      if (onlyWhileVisible && document.visibilityState !== 'visible') return stop();
      if (timer !== undefined) return;
      renew();
      timer = setInterval(renew, renewEveryMs);
    };
    follow();
    if (onlyWhileVisible) document.addEventListener('visibilitychange', follow);
    return () => {
      stop();
      document.removeEventListener('visibilitychange', follow);
    };
  }, [roomCode, enabled, onlyWhileVisible]);
}
