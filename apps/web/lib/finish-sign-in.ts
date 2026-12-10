import type { ApiClient } from '@wgp/api-contract';
import { rememberSignedIn } from './account';
import { deviceStorage } from './device-list';
import { mirrorLibrary } from './library-mirror';
import { readRecentGames } from './recent-games';

export async function finishSignIn(api: ApiClient, storage = deviceStorage()): Promise<void> {
  const { email } = await api.getMe();
  try {
    const recentlyPlayed = readRecentGames(storage).map(({ slug }) => slug);
    mirrorLibrary(storage, await api.mergeLibrary({ recentlyPlayed }));
  } catch (error) {
    console.warn("This device's Recently played was not added to the Account", error);
  }
  rememberSignedIn(storage, email);
}
