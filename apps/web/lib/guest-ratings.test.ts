import { describe, expect, it } from 'vitest';
import {
  guestLineShown,
  guestRatingOf,
  markGuestLineShown,
  readGuestRatings,
  setGuestRating,
} from './guest-ratings';
import { memoryStorage } from './memory-storage';

describe("a Guest's Ratings on this device", () => {
  it('keeps one Rating per Game, newest first, and takes one back', () => {
    const storage = memoryStorage();

    setGuestRating(storage, 'golf-orbit', 1);
    setGuestRating(storage, 'master-chess', -1);
    setGuestRating(storage, 'golf-orbit', -1);

    expect(readGuestRatings(storage)).toEqual([
      { slug: 'golf-orbit', value: -1 },
      { slug: 'master-chess', value: -1 },
    ]);
    expect(guestRatingOf(readGuestRatings(storage), 'golf-orbit')).toBe(-1);

    setGuestRating(storage, 'golf-orbit', null);

    expect(readGuestRatings(storage)).toEqual([{ slug: 'master-chess', value: -1 }]);
    expect(guestRatingOf(readGuestRatings(storage), 'golf-orbit')).toBeNull();
  });

  it('keeps only the 100 newest Ratings', () => {
    const storage = memoryStorage();

    for (let index = 1; index <= 105; index += 1) setGuestRating(storage, `game-${index}`, 1);

    const slugs = readGuestRatings(storage).map(({ slug }) => slug);
    expect(slugs).toHaveLength(100);
    expect(slugs[0]).toBe('game-105');
    expect(slugs.at(-1)).toBe('game-6');
  });

  it('ignores stored entries that are not a slug with 1 or -1', () => {
    const storage = memoryStorage({
      'guest-ratings': JSON.stringify([
        { slug: 'golf-orbit', value: 1 },
        { slug: 'Bad Slug', value: 1 },
        { slug: 'master-chess', value: 2 },
      ]),
    });

    expect(readGuestRatings(storage)).toEqual([{ slug: 'golf-orbit', value: 1 }]);
  });

  it('remembers that the sign-in line was shown', () => {
    const storage = memoryStorage();
    expect(guestLineShown(storage)).toBe(false);

    markGuestLineShown(storage);

    expect(guestLineShown(storage)).toBe(true);
  });
});
