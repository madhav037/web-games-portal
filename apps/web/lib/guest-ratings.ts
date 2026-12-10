import type { OwnRating, RatingValue } from '@wgp/api-contract';
import { deviceList } from './device-list';
import { slugPattern } from './recent-games';

const maxGuestRatings = 100;
const guestLineKey = 'guest-rating-line';

function isGuestRating(value: unknown): value is OwnRating {
  if (typeof value !== 'object' || value === null) return false;
  const { slug, value: rating } = value as Record<string, unknown>;
  return typeof slug === 'string' && slugPattern.test(slug) && (rating === 1 || rating === -1);
}

export const guestRatings = deviceList({ key: 'guest-ratings', isItem: isGuestRating });
export const readGuestRatings = guestRatings.read;
export const clearGuestRatings = guestRatings.clear;

export function guestRatingOf(ratings: OwnRating[], slug: string): RatingValue | null {
  return ratings.find((rating) => rating.slug === slug)?.value ?? null;
}

export function setGuestRating(
  storage: Storage | undefined,
  slug: string,
  value: RatingValue | null,
): void {
  const rest = readGuestRatings(storage).filter((rating) => rating.slug !== slug);
  guestRatings.write(
    storage,
    (value === null ? rest : [{ slug, value }, ...rest]).slice(0, maxGuestRatings),
  );
}

export function guestLineShown(storage: Storage | undefined): boolean {
  try {
    return (storage?.getItem(guestLineKey) ?? null) !== null;
  } catch {
    return true;
  }
}

export function markGuestLineShown(storage: Storage | undefined): void {
  try {
    storage?.setItem(guestLineKey, '1');
  } catch (error) {
    console.warn('This browser would not keep the Guest Rating line', error);
  }
}
