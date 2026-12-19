import type { ApiClient } from '@wgp/api-contract';
import { deviceStorage } from './device-list';
import { rememberPending, takePending } from './pending-step';
import { slugPattern } from './recent-games';
import { gamePath, roomPath } from './seo';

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
  api: ApiClient,
  storage = deviceStorage(),
  now = Date.now(),
): Promise<string> {
  const { createRoomFor, returnTo } = takePending(storage, key, now) ?? {};
  if (typeof createRoomFor === 'string' && slugPattern.test(createRoomFor)) {
    try {
      return `${roomPath((await api.createRoom(createRoomFor)).code)}${inviteHash}`;
    } catch {
      return gamePath(createRoomFor);
    }
  }
  return typeof returnTo === 'string' && /^\/r\/[a-z0-9]+$/i.test(returnTo) ? returnTo : '/';
}
