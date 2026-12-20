import type { RoomInvite } from '@wgp/api-contract/friends';
import { useCallback, useEffect, useState } from 'react';
import type { UserEvent } from './friend-presence';
import { friendsApi } from './friends-api';
import {
  applyInviteEvent,
  inviteLine,
  isInviteEvent,
  liveInvites,
  nextInviteExpiry,
} from './room-invites';

export interface RoomInvites {
  invites: RoomInvite[];
  announcement: string;
  refetch(): void;
  apply(event: UserEvent): void;
  dismiss(code: string): void;
}

export function useRoomInvites(exceptRoom?: string): RoomInvites {
  const [held, setHeld] = useState<RoomInvite[]>([]);
  const [announcement, setAnnouncement] = useState('');
  const [now, setNow] = useState(() => Date.now());

  const refetch = useCallback(() => {
    friendsApi()
      .listRoomInvites()
      .then((invites) => {
        setNow(Date.now());
        setHeld(invites);
      })
      .catch(() => undefined);
  }, []);

  const apply = useCallback(
    (event: UserEvent) => {
      if (isInviteEvent(event) && event.invite.roomCode !== exceptRoom) {
        setAnnouncement(inviteLine(event.invite));
      }
      setNow(Date.now());
      setHeld((invites) => applyInviteEvent(invites, event));
      if (event.type === 'friend-removed') refetch();
    },
    [exceptRoom, refetch],
  );

  const dismiss = useCallback((code: string) => {
    setHeld((invites) => invites.filter(({ roomCode }) => roomCode !== code));
    void friendsApi()
      .dismissRoomInvite(code)
      .catch(() => undefined);
  }, []);

  const expiry = nextInviteExpiry(held, now);
  useEffect(() => {
    if (expiry === undefined) return;
    const timer = setTimeout(() => setNow(Date.now()), Math.max(0, expiry - Date.now()) + 50);
    return () => clearTimeout(timer);
  }, [expiry]);

  return { invites: liveInvites(held, now, exceptRoom), announcement, refetch, apply, dismiss };
}
