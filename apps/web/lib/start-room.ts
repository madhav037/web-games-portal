import { ApiError } from '@wgp/api-contract/api-error';
import type { ChatAccess } from '@wgp/api-contract/rooms';
import { inviteHash, rememberAfterSignIn } from './after-sign-in';
import { suspendedAccess } from './chat-access';
import { roomPath } from './room-path';
import { roomsApi } from './rooms-api';

export type RoomStart = { path: string } | { suspended: ChatAccess } | 'sign-in' | 'failed';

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
    const suspended = suspendedAccess(error);
    return suspended ? { suspended } : 'failed';
  }
}
