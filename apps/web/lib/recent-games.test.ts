import { describe, expect, it } from 'vitest';
import { memoryStorage } from './memory-storage';
import { clearRecentGames, readRecentGames, recentGamesKey, rememberGame } from './recent-games';

const game = (index: number) => ({
  slug: `game-${index}`,
  title: `Game ${index}`,
  thumbnailUrl: `https://static.playgama.com/game-${index}.png`,
  squareThumbnailUrl: `https://static.playgama.com/game-${index}/icon/square.png`,
});

describe('recent games on this device', () => {
  it('starts empty', () => {
    expect(readRecentGames(memoryStorage())).toEqual([]);
  });

  it('keeps the newest Game first and moves a replayed Game back to the front', () => {
    const storage = memoryStorage();

    rememberGame(storage, game(1));
    rememberGame(storage, game(2));
    rememberGame(storage, game(1));

    expect(readRecentGames(storage).map(({ slug }) => slug)).toEqual(['game-1', 'game-2']);
  });

  it('keeps only the 24 most recent Games', () => {
    const storage = memoryStorage();

    for (let index = 1; index <= 30; index += 1) rememberGame(storage, game(index));

    const slugs = readRecentGames(storage).map(({ slug }) => slug);
    expect(slugs).toHaveLength(24);
    expect(slugs[0]).toBe('game-30');
    expect(slugs.at(-1)).toBe('game-7');
  });

  it('stores only the slug, title and art', () => {
    const storage = memoryStorage();

    const listed = { ...game(1), embedUrl: 'https://example.com', featured: true };
    rememberGame(storage, listed);

    expect(JSON.parse(storage.getItem(recentGamesKey) ?? '')).toEqual([game(1)]);
  });

  it('still reads Games stored before square art, and Games without it', () => {
    const { slug, title, thumbnailUrl } = game(1);
    const storedBeforeSquareArt = { slug, title, thumbnailUrl };
    const storage = memoryStorage({
      [recentGamesKey]: JSON.stringify([
        storedBeforeSquareArt,
        { ...game(2), squareThumbnailUrl: null },
        { ...game(3), squareThumbnailUrl: 42 },
      ]),
    });

    expect(readRecentGames(storage)).toEqual([
      storedBeforeSquareArt,
      { ...game(2), squareThumbnailUrl: null },
    ]);
  });

  it('keeps the srcsets of our Thumbnail copies, and still reads records stored without them', () => {
    const storage = memoryStorage({
      [recentGamesKey]: JSON.stringify([game(2), { ...game(3), thumbnailSrcSet: 42 }]),
    });
    const copied = {
      ...game(1),
      thumbnailSrcSet: 'https://cdn.test/game-1/w160.webp 160w',
      squareThumbnailSrcSet: null,
    };

    const listed = { ...copied, embedUrl: 'https://example.com' };
    rememberGame(storage, listed);

    expect(readRecentGames(storage)).toEqual([copied, game(2)]);
  });

  it('forgets everything on Clear', () => {
    const storage = memoryStorage();
    rememberGame(storage, game(1));

    clearRecentGames(storage);

    expect(readRecentGames(storage)).toEqual([]);
    expect(storage.getItem(recentGamesKey)).toBeNull();
  });

  it.each([
    ['not JSON', '{oops'],
    ['not a list', '{"slug":"game-1"}'],
    ['a list of strings', '["game-1"]'],
  ])('reads stored data that is %s as empty', (_case, stored) => {
    expect(readRecentGames(memoryStorage({ [recentGamesKey]: stored }))).toEqual([]);
  });

  it('skips stored entries that are missing a field or have an unsafe slug', () => {
    const stored = JSON.stringify([
      game(1),
      { slug: 'game-2', title: 'Game 2' },
      { ...game(3), slug: '../admin' },
    ]);

    expect(readRecentGames(memoryStorage({ [recentGamesKey]: stored }))).toEqual([game(1)]);
  });

  it('still works when the browser refuses to store anything', () => {
    const storage = memoryStorage();
    storage.setItem = () => {
      throw new Error('QuotaExceededError');
    };

    expect(() => rememberGame(storage, game(1))).not.toThrow();
  });

  it('reads nothing and never throws when the browser blocks site data', () => {
    const blocked = memoryStorage();
    blocked.getItem = () => {
      throw new DOMException('Access is denied', 'SecurityError');
    };

    expect(readRecentGames(blocked)).toEqual([]);
    expect(readRecentGames(undefined)).toEqual([]);
    expect(() => rememberGame(blocked, game(1))).not.toThrow();
    expect(() => rememberGame(undefined, game(1))).not.toThrow();
    expect(() => clearRecentGames(undefined)).not.toThrow();
  });
});
