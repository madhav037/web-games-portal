import type { Friend, Presence, RoomInvite } from '@wgp/api-contract/friends';

export type UserEvent =
  | { v: 1; type: 'presence-changed'; friendId: string; presence: Presence }
  | { v: 1; type: 'friend-added'; friend: Friend }
  | { v: 1; type: 'friend-removed'; friendId: string }
  | { v: 1; type: 'room-invite'; invite: RoomInvite }
  | { v: 1; type: 'room-invite-gone'; roomCode: string }
  | { v: 1; type: string };

const none: Presence = { state: 'none' };
const order: Presence['state'][] = ['in-room', 'playing', 'online', 'none'];

export const renewEveryMs = 25_000;

export function shownPresence(presence: Presence, now: number): Presence {
  return presence.until && Date.parse(presence.until) <= now ? none : presence;
}

export function presenceLine(presence: Presence): string | null {
  if (presence.state === 'in-room') return `In a room · ${presence.gameTitle ?? ''}`;
  if (presence.state === 'playing') return `Playing ${presence.gameTitle ?? ''}`;
  return presence.state === 'online' ? 'Online' : null;
}

export function nextExpiry(friends: Friend[], now: number): number | undefined {
  const ends = friends
    .map(({ presence }) => (presence.until ? Date.parse(presence.until) : Infinity))
    .filter((end) => end > now && end !== Infinity);
  return ends.length > 0 ? Math.min(...ends) : undefined;
}

function sortFriends(friends: Friend[], now: number): Friend[] {
  const rank = (one: Friend) => order.indexOf(shownPresence(one.presence, now).state);
  return [...friends].sort(
    (a, b) =>
      rank(a) - rank(b) || a.chatName.localeCompare(b.chatName, 'en', { sensitivity: 'base' }),
  );
}

const groups = [
  { key: 'playing', title: 'Playing now', states: ['in-room', 'playing'] },
  { key: 'online', title: 'Online', states: ['online'] },
  { key: 'others', title: 'Everyone else', states: ['none'] },
] as const;

export function presenceGroups(friends: Friend[], now: number) {
  const sorted = sortFriends(friends, now);
  return groups
    .map(({ key, title, states }) => ({
      key,
      title,
      friends: sorted.filter((one) =>
        (states as readonly string[]).includes(shownPresence(one.presence, now).state),
      ),
    }))
    .filter((group) => group.friends.length > 0);
}

const isType = <T extends UserEvent['type']>(
  event: UserEvent,
  type: T,
): event is Extract<UserEvent, { type: T }> => event.type === type;

export function applyUserEvent(friends: Friend[], event: UserEvent): Friend[] {
  if (isType(event, 'presence-changed')) {
    return friends.map((one) =>
      one.friendId === event.friendId ? { ...one, presence: event.presence } : one,
    );
  }
  if (isType(event, 'friend-added')) {
    const others = friends.filter(({ friendId }) => friendId !== event.friend.friendId);
    return [...others, event.friend];
  }
  if (isType(event, 'friend-removed')) {
    return friends.filter(({ friendId }) => friendId !== event.friendId);
  }
  return friends;
}

export function announcementFor(friends: Friend[], event: UserEvent): string | undefined {
  if (isType(event, 'friend-added')) return `${event.friend.chatName} is now your friend`;
  const id = 'friendId' in event && typeof event.friendId === 'string' ? event.friendId : undefined;
  const known = friends.find(({ friendId }) => friendId === id);
  if (!known) return undefined;
  if (isType(event, 'friend-removed')) return `${known.chatName} is no longer on your friends list`;
  if (!isType(event, 'presence-changed')) return undefined;
  const line = presenceLine(event.presence);
  return line ? `${known.chatName}: ${line}` : undefined;
}
