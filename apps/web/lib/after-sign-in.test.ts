import type { RoomsApiClient } from '@wgp/api-contract/rooms';
import { describe, expect, it, vi } from 'vitest';
import { pathAfterSignIn, rememberAfterSignIn } from './after-sign-in';
import { memoryStorage } from './memory-storage';

function fakeApi(createRoom: RoomsApiClient['createRoom']) {
  return { createRoom: vi.fn(createRoom) };
}

const roomFor = fakeApi(async () => ({ code: 'k7wq9mxe', url: 'http://site.test/r/k7wq9mxe' }));

describe('where a Player lands after signing in', () => {
  it('goes home when nothing was waiting', async () => {
    expect(await pathAfterSignIn(roomFor, memoryStorage())).toBe('/');
  });

  it('makes the room a Guest asked for and opens its invite, once', async () => {
    const storage = memoryStorage();
    rememberAfterSignIn({ createRoomFor: 'golf-orbit' }, storage);

    expect(await pathAfterSignIn(roomFor, storage)).toBe('/r/k7wq9mxe#invite');
    expect(roomFor.createRoom).toHaveBeenCalledWith('golf-orbit');
    expect(await pathAfterSignIn(roomFor, storage)).toBe('/');
  });

  it('goes back to the Game page when the room cannot be made', async () => {
    const storage = memoryStorage();
    rememberAfterSignIn({ createRoomFor: 'golf-orbit' }, storage);
    const failing = fakeApi(async () => {
      throw new Error('down');
    });

    expect(await pathAfterSignIn(failing, storage)).toBe('/game/golf-orbit');
  });

  it('goes back to the room a Guest signed in from, and nowhere else', async () => {
    const storage = memoryStorage();
    rememberAfterSignIn({ returnTo: '/r/k7wq9mxe' }, storage);
    expect(await pathAfterSignIn(roomFor, storage)).toBe('/r/k7wq9mxe');

    rememberAfterSignIn({ returnTo: 'https://elsewhere.test/r/x' }, storage);
    expect(await pathAfterSignIn(roomFor, storage)).toBe('/');

    rememberAfterSignIn({ returnTo: '/r/x/../../admin' }, storage);
    expect(await pathAfterSignIn(roomFor, storage)).toBe('/');
  });

  it('goes back to the Friend link or the Friends page a Guest signed in from', async () => {
    const storage = memoryStorage();
    rememberAfterSignIn({ returnTo: '/f/k7wq9mxe' }, storage);
    expect(await pathAfterSignIn(roomFor, storage)).toBe('/f/k7wq9mxe');

    rememberAfterSignIn({ returnTo: '/friends' }, storage);
    expect(await pathAfterSignIn(roomFor, storage)).toBe('/friends');

    rememberAfterSignIn({ returnTo: '/f/x/../../admin' }, storage);
    expect(await pathAfterSignIn(roomFor, storage)).toBe('/');
  });

  it('goes home after an unreadable or stale entry', async () => {
    expect(await pathAfterSignIn(roomFor, memoryStorage({ 'after-sign-in': '{oops' }))).toBe('/');

    const storage = memoryStorage();
    rememberAfterSignIn({ createRoomFor: 'golf-orbit' }, storage, 0);
    expect(await pathAfterSignIn(roomFor, storage, 60 * 60 * 1000)).toBe('/');
  });
});
