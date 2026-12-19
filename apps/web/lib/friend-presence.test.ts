import type { Friend } from '@wgp/api-contract/friends';
import { describe, expect, it } from 'vitest';
import {
  announcementFor,
  applyUserEvent,
  nextExpiry,
  presenceLine,
  shownPresence,
  sortFriends,
} from './friend-presence';

const now = Date.parse('2026-12-19T10:00:00.000Z');
const later = (seconds: number) => new Date(now + seconds * 1000).toISOString();

const friend = (chatName: string, presence: Friend['presence'] = { state: 'none' }): Friend => ({
  friendId: `id-${chatName}`,
  chatName,
  presence,
});

const online = { state: 'online', until: later(60) } as const;
const inRoom = {
  state: 'in-room',
  gameSlug: 'golf-orbit',
  gameTitle: 'Golf Orbit',
  until: later(60),
} as const;
const playing = {
  state: 'playing',
  gameSlug: 'water-sort',
  gameTitle: 'Water Sort',
  until: later(600),
} as const;

describe('Presence on the Friends screen', () => {
  it('reads a state as one line, with the Game when there is one', () => {
    expect(presenceLine(inRoom)).toBe('In a room · Golf Orbit');
    expect(presenceLine(playing)).toBe('Playing Water Sort');
    expect(presenceLine(online)).toBe('Online');
    expect(presenceLine({ state: 'none' })).toBeNull();
  });

  it('drops a state once its until has passed', () => {
    expect(shownPresence(online, now)).toEqual(online);
    expect(shownPresence(online, now + 60_000)).toEqual({ state: 'none' });
    expect(shownPresence({ state: 'none' }, now)).toEqual({ state: 'none' });
  });

  it('finds the next moment a shown state runs out', () => {
    expect(nextExpiry([friend('Mia', playing), friend('Leo', online), friend('Ada')], now)).toBe(
      now + 60_000,
    );
    expect(nextExpiry([friend('Mia', { ...online, until: later(-1) })], now)).toBeUndefined();
  });

  it('sorts in a room, playing, online, then nothing, each by chat name, counting expired as nothing', () => {
    const sorted = sortFriends(
      [
        friend('zed'),
        friend('Bea', online),
        friend('Cal', playing),
        friend('ada', { ...inRoom, until: later(-5) }),
        friend('Dan', inRoom),
        friend('Abe', playing),
      ],
      now,
    );

    expect(sorted.map(({ chatName }) => chatName)).toEqual([
      'Dan',
      'Abe',
      'Cal',
      'Bea',
      'ada',
      'zed',
    ]);
  });

  it('applies presence-changed, friend-added and friend-removed, ignoring the unknown', () => {
    const list = [friend('Mia'), friend('Leo', online)];

    const changed = applyUserEvent(list, {
      v: 1,
      type: 'presence-changed',
      friendId: 'id-Mia',
      presence: playing,
    });
    expect(changed.find(({ chatName }) => chatName === 'Mia')?.presence).toEqual(playing);

    const added = applyUserEvent(list, { v: 1, type: 'friend-added', friend: friend('Ada') });
    expect(added.map(({ chatName }) => chatName)).toEqual(['Mia', 'Leo', 'Ada']);
    expect(
      applyUserEvent(added, { v: 1, type: 'friend-added', friend: friend('Ada') }),
    ).toHaveLength(3);

    const removed = applyUserEvent(list, { v: 1, type: 'friend-removed', friendId: 'id-Leo' });
    expect(removed.map(({ chatName }) => chatName)).toEqual(['Mia']);

    expect(applyUserEvent(list, { v: 1, type: 'room-invite' })).toBe(list);
    expect(
      applyUserEvent(list, {
        v: 1,
        type: 'presence-changed',
        friendId: 'id-nobody',
        presence: online,
      }),
    ).toEqual(list);
  });

  it('announces a change politely in words, and nothing when a Friend goes quiet', () => {
    const list = [friend('Mia'), friend('Leo', online)];

    expect(
      announcementFor(list, {
        v: 1,
        type: 'presence-changed',
        friendId: 'id-Mia',
        presence: inRoom,
      }),
    ).toBe('Mia: In a room · Golf Orbit');
    expect(
      announcementFor(list, {
        v: 1,
        type: 'presence-changed',
        friendId: 'id-Leo',
        presence: { state: 'none' },
      }),
    ).toBeUndefined();
    expect(announcementFor(list, { v: 1, type: 'friend-added', friend: friend('Ada') })).toBe(
      'Ada is now your friend',
    );
    expect(announcementFor(list, { v: 1, type: 'friend-removed', friendId: 'id-Leo' })).toBe(
      'Leo is no longer on your friends list',
    );
  });
});
