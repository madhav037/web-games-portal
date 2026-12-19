import { deviceStorage } from './device-list';
import { rememberPending, takePending } from './pending-step';
import { roomsApi } from './rooms-api';
import { slugPattern } from './recent-games';
import { gamePath } from './game-path';
import { roomPath } from './room-path';

const key = 'after-sign-in';

export type AfterSignIn = { createRoomFor: string } | { returnTo: string };

export const inviteHash = '#invite';

export function rememberAfterSignIn(
  step: AfterSignIn,
  storage = deviceStorage(),
  now = Date.now(),
): void {
  rememberPending(storage, key, step, now);
}

export async function pathAfterSignIn(
  rooms: Pick<ReturnType<typeof roomsApi>, 'createRoom'> = roomsApi(),
  storage = deviceStorage(),
  now = Date.now(),
): Promise<string> {
  const { createRoomFor, returnTo } = takePending(storage, key, now) ?? {};
  if (typeof createRoomFor === 'string' && slugPattern.test(createRoomFor)) {
    try {
      return `${roomPath((await rooms.createRoom(createRoomFor)).code)}${inviteHash}`;
    } catch {
      return gamePath(createRoomFor);
    }
  }
  return typeof returnTo === 'string' && /^\/r\/[a-z0-9]+$/i.test(returnTo) ? returnTo : '/';
}
