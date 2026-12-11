import type { ApiClient, Library } from '@wgp/api-contract';
import { describe, expect, it, vi } from 'vitest';
import { readSignedInLetter } from './account';
import { finishSignIn } from './finish-sign-in';
import { readGuestRatings, setGuestRating } from './guest-ratings';
import { mirrorLibrary } from './library-mirror';
import { memoryStorage } from './memory-storage';
import { readRecentGames, rememberGame } from './recent-games';

const tile = (slug: string) => ({
  slug,
  title: slug,
  embedUrl: `https://play.test/${slug}`,
  thumbnailUrl: `https://img.test/${slug}.png`,
  thumbnailSrcSet: null,
  squareThumbnailUrl: null,
  squareThumbnailSrcSet: null,
  publishedAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-01T00:00:00.000Z',
  featured: false,
});

const account: Library = {
  favorites: [],
  recentlyPlayed: [
    { ...tile('master-chess'), thumbnailSrcSet: 'https://cdn.test/master-chess/w160.webp 160w' },
    tile('golf-orbit'),
  ],
};

function fakeApi(mergeLibrary: ApiClient['mergeLibrary']) {
  return {
    getMe: async () => ({ email: 'sam@example.com' }),
    mergeLibrary: vi.fn(mergeLibrary),
  } as unknown as ApiClient & { mergeLibrary: ReturnType<typeof vi.fn> };
}

describe("the device's copy of the Account's Library", () => {
  it("replaces the device's Recently played with the Account's, in its order", () => {
    const storage = memoryStorage();
    rememberGame(storage, tile('tile-valley'));

    mirrorLibrary(storage, account);

    expect(readRecentGames(storage)).toEqual([
      {
        slug: 'master-chess',
        title: 'master-chess',
        thumbnailUrl: 'https://img.test/master-chess.png',
        thumbnailSrcSet: 'https://cdn.test/master-chess/w160.webp 160w',
        squareThumbnailUrl: null,
        squareThumbnailSrcSet: null,
      },
      {
        slug: 'golf-orbit',
        title: 'golf-orbit',
        thumbnailUrl: 'https://img.test/golf-orbit.png',
        thumbnailSrcSet: null,
        squareThumbnailUrl: null,
        squareThumbnailSrcSet: null,
      },
    ]);
  });

  it("sends the device's Recently played and Guest Ratings at sign-in, then mirrors the Account", async () => {
    const storage = memoryStorage();
    rememberGame(storage, tile('golf-orbit'));
    rememberGame(storage, tile('tile-valley'));
    setGuestRating(storage, 'golf-orbit', 1);
    const api = fakeApi(async () => account);

    await finishSignIn(api, storage);

    expect(api.mergeLibrary).toHaveBeenCalledWith({
      recentlyPlayed: ['tile-valley', 'golf-orbit'],
      ratings: [{ slug: 'golf-orbit', value: 1 }],
    });
    expect(readGuestRatings(storage)).toEqual([]);
    expect(readRecentGames(storage).map(({ slug }) => slug)).toEqual([
      'master-chess',
      'golf-orbit',
    ]);
    expect(readSignedInLetter(storage)).toBe('S');
  });

  it("still signs in and keeps the device's lists when the merge fails", async () => {
    const storage = memoryStorage();
    rememberGame(storage, tile('golf-orbit'));
    setGuestRating(storage, 'golf-orbit', -1);
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);

    await finishSignIn(
      fakeApi(async () => {
        throw new Error('down');
      }),
      storage,
    );

    expect(readSignedInLetter(storage)).toBe('S');
    expect(readRecentGames(storage).map(({ slug }) => slug)).toEqual(['golf-orbit']);
    expect(readGuestRatings(storage)).toEqual([{ slug: 'golf-orbit', value: -1 }]);
  });
});
