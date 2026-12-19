import { rememberPending, takePending } from './pending-step';
import { slugPattern } from './recent-games';

const pendingFavoriteKey = 'pending-favorite';

export function rememberPendingFavorite(
  storage: Storage | undefined,
  slug: string,
  now = Date.now(),
): void {
  rememberPending(storage, pendingFavoriteKey, { slug }, now);
}

export function takePendingFavorite(
  storage: Storage | undefined,
  now = Date.now(),
): string | undefined {
  const slug = takePending(storage, pendingFavoriteKey, now)?.slug;
  return typeof slug === 'string' && slugPattern.test(slug) ? slug : undefined;
}
