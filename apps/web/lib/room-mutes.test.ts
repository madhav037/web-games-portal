import { describe, expect, it } from 'vitest';
import { memoryStorage } from './memory-storage';
import { mutedIn, roomMutes, roomMutesKey, toggleMute } from './room-mutes';

const leo = '0193f0a4-0000-7000-8000-000000000001';
const ava = '0193f0a4-0000-7000-8000-000000000002';

describe('muted members kept in this browser', () => {
  it('keeps muted members per room under room-mutes', () => {
    const storage = memoryStorage();

    toggleMute(storage, 'abcdefgh', leo);
    toggleMute(storage, 'abcdefgh', ava);
    toggleMute(storage, 'zzzzzzzz', ava);

    expect(roomMutesKey).toBe('room-mutes');
    expect(mutedIn(roomMutes.read(storage), 'abcdefgh')).toEqual(new Set([leo, ava]));
    expect(mutedIn(roomMutes.read(storage), 'zzzzzzzz')).toEqual(new Set([ava]));
    expect(mutedIn(roomMutes.read(storage), 'other123')).toEqual(new Set());
  });

  it('unmutes a muted member in that room only', () => {
    const storage = memoryStorage();
    toggleMute(storage, 'abcdefgh', leo);
    toggleMute(storage, 'zzzzzzzz', leo);

    toggleMute(storage, 'abcdefgh', leo);

    expect(mutedIn(roomMutes.read(storage), 'abcdefgh')).toEqual(new Set());
    expect(mutedIn(roomMutes.read(storage), 'zzzzzzzz')).toEqual(new Set([leo]));
  });

  it('ignores stored entries of the wrong shape', () => {
    const storage = memoryStorage({
      'room-mutes': JSON.stringify([{ code: 'abcdefgh', memberId: leo }, { code: 1 }, 'x']),
    });

    expect(roomMutes.read(storage)).toEqual([{ code: 'abcdefgh', memberId: leo }]);
  });
});
