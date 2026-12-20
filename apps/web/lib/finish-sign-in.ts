import type { ApiClient } from '@wgp/api-contract';
import { readAgeAnswer, rememberSignedIn, saveAgeAnswer } from './account';
import { deviceStorage } from './device-list';
import { clearGuestRatings, readGuestRatings } from './guest-ratings';
import { mirrorLibrary } from './library-mirror';
import { readRecentGames } from './recent-games';

export async function finishSignIn(api: ApiClient, storage = deviceStorage()): Promise<void> {
  const { email } = await api.getMe();
  try {
    const recentlyPlayed = readRecentGames(storage).map(({ slug }) => slug);
    const ratings = readGuestRatings(storage);
    mirrorLibrary(storage, await api.mergeLibrary({ recentlyPlayed, ratings }));
    clearGuestRatings(storage);
  } catch (error) {
    console.warn("This device's Recently played and Ratings were not added to the Account", error);
  }
  if (!readAgeAnswer(storage)) saveAgeAnswer(storage, 'adult');
  rememberSignedIn(storage, email);
}
