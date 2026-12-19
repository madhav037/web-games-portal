import type { RoomInvite } from '@wgp/api-contract/friends';
import { describe, expect, it } from 'vitest';
import { applyInviteEvent, inviteLine, liveInvites, nextInviteExpiry } from './room-invites';

const now = Date.parse('2026-12-19T10:00:00.000Z');
const later = (seconds: number) => new Date(now + seconds * 1000).toISOString();

const invite = (roomCode: string, seconds = 600): RoomInvite => ({
  roomCode,
  gameSlug: 'water-sort',
  gameTitle: 'Water Sort',
  fromChatName: 'Leo',
  expiresAt: later(seconds),
});

describe('room invites', () => {
  it('adds a new invite first and replaces an older one for the same room', () => {
    const older = invite('aaaa2222', 60);
    const fresh = invite('aaaa2222', 600);
    const other = invite('bbbb3333');
    expect(applyInviteEvent([other, older], { v: 1, type: 'room-invite', invite: fresh })).toEqual([
      fresh,
      other,
    ]);
  });

  it('drops the invite a room-invite-gone event names and ignores other events', () => {
    const one = invite('aaaa2222');
    const two = invite('bbbb3333');
    expect(
      applyInviteEvent([one, two], { v: 1, type: 'room-invite-gone', roomCode: 'aaaa2222' }),
    ).toEqual([two]);
    expect(applyInviteEvent([one], { v: 1, type: 'friend-removed', friendId: 'x' })).toEqual([one]);
  });

  it('shows only invites that have not expired, without the room the Player is in', () => {
    const gone = invite('aaaa2222', 0);
    const here = invite('bbbb3333');
    const there = invite('cccc4444');
    expect(liveInvites([gone, here, there], now, 'bbbb3333')).toEqual([there]);
    expect(liveInvites([gone, here], now)).toEqual([here]);
  });

  it('finds the next expiry still ahead', () => {
    expect(nextInviteExpiry([invite('a', 0), invite('b', 90), invite('c', 30)], now)).toBe(
      now + 30_000,
    );
    expect(nextInviteExpiry([invite('a', 0)], now)).toBeUndefined();
  });

  it('says who invited the Player to which Game', () => {
    expect(inviteLine(invite('aaaa2222'))).toBe('Leo invited you to play Water Sort');
  });
});
