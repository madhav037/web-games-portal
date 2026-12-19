import { ApiError } from '@wgp/api-contract/api-error';
import { forgetSignedIn, rememberSignedIn } from './account';
import { browserApi } from './browser-api';
import { deviceStorage } from './device-list';
import { takePendingFavorite } from './favorites';

export async function confirmSignedIn(signal: AbortSignal): Promise<void> {
  try {
    const { email } = await (await browserApi(signal)).getMe();
    rememberSignedIn(deviceStorage(), email);
  } catch (error) {
    if (error instanceof ApiError && error.code === 'NOT_SIGNED_IN') {
      forgetSignedIn(deviceStorage());
    }
  }
}

export async function savePendingFavorite(): Promise<void> {
  const slug = takePendingFavorite(deviceStorage());
  if (!slug) return;
  try {
    await (await browserApi()).addFavorite(slug);
  } catch (error) {
    console.warn('The Favorite asked for before sign-in was not saved', error);
  }
}
