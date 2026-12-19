import { ApiError } from '@wgp/api-contract/api-error';
import { inviteHash, rememberAfterSignIn } from './after-sign-in';
import { roomPath } from './room-path';
import { roomsApi } from './rooms-api';

export type RoomStart = { path: string } | 'sign-in' | 'failed';

function signInFirst(slug: string): RoomStart {
  rememberAfterSignIn({ createRoomFor: slug });
  return 'sign-in';
}

export async function startRoom(slug: string, signedIn: boolean): Promise<RoomStart> {
  if (!signedIn) return signInFirst(slug);
  try {
    const { code } = await roomsApi().createRoom(slug);
    return { path: `${roomPath(code)}${inviteHash}` };
  } catch (error) {
    if (error instanceof ApiError && error.code === 'NOT_SIGNED_IN') return signInFirst(slug);
    return 'failed';
  }
}
