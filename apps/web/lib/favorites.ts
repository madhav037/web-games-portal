import { slugPattern } from './recent-games';

const pendingFavoriteKey = 'pending-favorite';
const pendingLifetimeMs = 60 * 60 * 1000;

export function rememberPendingFavorite(
  storage: Storage | undefined,
  slug: string,
  now = Date.now(),
): void {
  try {
    storage?.setItem(pendingFavoriteKey, JSON.stringify({ slug, at: now }));
  } catch (error) {
    console.warn('This browser would not keep the Favorite to save', error);
  }
}

export function takePendingFavorite(
  storage: Storage | undefined,
  now = Date.now(),
): string | undefined {
  try {
    const raw = storage?.getItem(pendingFavoriteKey);
    if (!raw) return undefined;
    storage?.removeItem(pendingFavoriteKey);
    const value: unknown = JSON.parse(raw);
    if (typeof value !== 'object' || value === null) return undefined;
    const { slug, at } = value as Record<string, unknown>;
    const fresh = typeof at === 'number' && now - at < pendingLifetimeMs;
    return fresh && typeof slug === 'string' && slugPattern.test(slug) ? slug : undefined;
  } catch {
    return undefined;
  }
}
