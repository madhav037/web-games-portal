import type { RoomInvite } from '@wgp/api-contract/friends';
import type { UserEvent } from './friend-presence';

export const isInviteEvent = (
  event: UserEvent,
): event is { v: 1; type: 'room-invite'; invite: RoomInvite } =>
  event.type === 'room-invite' && 'invite' in event;

const isGone = (event: UserEvent): event is { v: 1; type: 'room-invite-gone'; roomCode: string } =>
  event.type === 'room-invite-gone' && 'roomCode' in event;

export function applyInviteEvent(invites: RoomInvite[], event: UserEvent): RoomInvite[] {
  if (isInviteEvent(event)) {
    return [event.invite, ...invites.filter(({ roomCode }) => roomCode !== event.invite.roomCode)];
  }
  if (isGone(event)) return invites.filter(({ roomCode }) => roomCode !== event.roomCode);
  return invites;
}

export function liveInvites(invites: RoomInvite[], now: number, exceptRoom?: string): RoomInvite[] {
  return invites.filter(
    ({ roomCode, expiresAt }) => roomCode !== exceptRoom && Date.parse(expiresAt) > now,
  );
}

export function nextInviteExpiry(invites: RoomInvite[], now: number): number | undefined {
  const ends = invites.map(({ expiresAt }) => Date.parse(expiresAt)).filter((end) => end > now);
  return ends.length > 0 ? Math.min(...ends) : undefined;
}

export const inviteLine = ({ fromChatName, gameTitle }: RoomInvite) =>
  `${fromChatName} invited you to play ${gameTitle}`;
