import type { Library } from '@wgp/api-contract';
import { ApiError } from '@wgp/api-contract/api-error';
import { forgetSignedIn } from './account';
import { browserApi } from './browser-api';
import { deviceStorage } from './device-list';
import { recentGame, recentGames } from './recent-games';

export function mirrorLibrary(
  storage: Storage | undefined,
  { recentlyPlayed }: Pick<Library, 'recentlyPlayed'>,
): void {
  recentGames.write(storage, recentlyPlayed.map(recentGame));
}

export async function refreshLibrary(signal?: AbortSignal): Promise<Library> {
  try {
    const library = await (await browserApi(signal)).getLibrary();
    mirrorLibrary(deviceStorage(), library);
    return library;
  } catch (error) {
    if (error instanceof ApiError && error.code === 'NOT_SIGNED_IN')
      forgetSignedIn(deviceStorage());
    throw error;
  }
}
