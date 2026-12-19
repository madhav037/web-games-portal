import type { RoomsApiClient } from '@wgp/api-contract/rooms';
import { deviceStorage } from './device-list';
import { rememberPending, takePending } from './pending-step';
import { slugPattern } from './recent-games';
import { gamePath } from './game-path';
import { roomPath } from './room-path';

const key = 'after-sign-in';

export type AfterSignIn = { createRoomFor: string } | { returnTo: string };

export const inviteHash = '#invite';

const returnPaths = /^(\/[rf]\/[a-z0-9]+|\/friends)$/i;

export function rememberAfterSignIn(
  step: AfterSignIn,
  storage = deviceStorage(),
  now = Date.now(),
): void {
  rememberPending(storage, key, step, now);
}

export async function pathAfterSignIn(
  rooms?: Pick<RoomsApiClient, 'createRoom'>,
  storage = deviceStorage(),
  now = Date.now(),
): Promise<string> {
  const { createRoomFor, returnTo } = takePending(storage, key, now) ?? {};
  if (typeof createRoomFor === 'string' && slugPattern.test(createRoomFor)) {
    try {
      const client = rooms ?? (await import('./rooms-api')).roomsApi();
      return `${roomPath((await client.createRoom(createRoomFor)).code)}${inviteHash}`;
    } catch {
      return gamePath(createRoomFor);
    }
  }
  return typeof returnTo === 'string' && returnPaths.test(returnTo) ? returnTo : '/';
}
