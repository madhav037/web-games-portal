import type { GamesLike, GamesLikeItem } from '@wgp/api-contract';
import { describe, expect, it } from 'vitest';
import { answerSentence, browseMoreLinks, matchFacts } from './games-like';

const puzzle = { slug: 'puzzle', name: 'Puzzle' } as const;
const boardCard = { slug: 'board-card', name: 'Board & Card' } as const;
const mahjong = { slug: 'mahjong', name: 'Mahjong' };
const tiles = { slug: 'tiles', name: 'Tiles' };
const relaxing = { slug: 'relaxing', name: 'Relaxing' };

function match(title: string, shares: Partial<GamesLikeItem> = {}): GamesLikeItem {
  const slug = title.toLowerCase().replaceAll(' ', '-');
  return {
    slug,
    title,
    embedUrl: `https://example.com/${slug}`,
    thumbnailUrl: `https://example.com/${slug}.png`,
    thumbnailSrcSet: null,
    squareThumbnailUrl: null,
    squareThumbnailSrcSet: null,
    publishedAt: '2026-11-01T00:00:00.000Z',
    updatedAt: '2026-11-01T00:00:00.000Z',
    featured: false,
    category: puzzle,
    sharedCategories: [puzzle],
    sharedTags: [tiles],
    playsOnPhone: true,
    playsOnPc: true,
    minutesThisWeek: null,
    ...shares,
  };
}

function gamesLike(games: GamesLikeItem[]): GamesLike {
  return {
    game: {
      slug: 'mahjong-garden',
      title: 'Mahjong Garden',
      thumbnailUrl: 'https://example.com/mahjong-garden.png',
      categories: [boardCard, puzzle],
      tags: [
        { ...mahjong, gameCount: 2 },
        { ...relaxing, gameCount: 40 },
        { ...tiles, gameCount: 9 },
      ],
    },
    matchCount: games.length,
    indexable: false,
    games,
  };
}

describe('answerSentence', () => {
  it('names the first three matches and the Category and Tags most of them share', () => {
    const sentence = answerSentence(
      gamesLike([
        match('Tile Trip', { sharedCategories: [boardCard, puzzle], sharedTags: [mahjong, tiles] }),
        match('Mahjong Club', { sharedCategories: [boardCard], sharedTags: [mahjong, tiles] }),
        match('Zen Tiles', { sharedCategories: [boardCard], sharedTags: [mahjong, relaxing] }),
        match('Fourth Game', { sharedCategories: [puzzle], sharedTags: [relaxing] }),
      ]),
    );

    expect(sentence).toBe(
      'The closest matches to Mahjong Garden on Playnest are Tile Trip, Mahjong Club, and Zen Tiles: they share its Board & Card Category and its Mahjong Tag.',
    );
  });

  it('lists every Tag tied for most shared, most specific first', () => {
    const sentence = answerSentence(
      gamesLike([
        match('Tile Trip', { sharedTags: [tiles, mahjong] }),
        match('Mahjong Club', { sharedTags: [tiles, mahjong] }),
      ]),
    );

    expect(sentence).toBe(
      'The closest matches to Mahjong Garden on Playnest are Tile Trip and Mahjong Club: they share its Puzzle Category and its Mahjong and Tiles Tags.',
    );
  });

  it('names the single match when there is only one', () => {
    expect(answerSentence(gamesLike([match('Tile Trip')]))).toBe(
      'The closest match to Mahjong Garden on Playnest is Tile Trip: it shares its Puzzle Category and its Tiles Tag.',
    );
  });

  it('names only Tags when the matches share no Category', () => {
    expect(
      answerSentence(
        gamesLike([match('Tile Trip', { sharedCategories: [], sharedTags: [mahjong, tiles] })]),
      ),
    ).toBe(
      'The closest match to Mahjong Garden on Playnest is Tile Trip: it shares its Mahjong and Tiles Tags.',
    );
  });
});

describe('matchFacts', () => {
  it('lists every shared Category apart from the shared Tags, and the phone and PC fact', () => {
    expect(
      matchFacts(
        match('Tile Trip', { sharedCategories: [boardCard, puzzle], sharedTags: [mahjong, tiles] }),
      ),
    ).toEqual({
      categories: 'Board & Card, Puzzle',
      tags: 'Mahjong, Tiles',
      devices: 'Phone and PC',
      played: null,
    });
  });

  it.each([
    [1, '1 minute played this week'],
    [42, '42 minutes played this week'],
    [12345, '12,345 minutes played this week'],
  ])('writes %i minutes this week as %s', (minutesThisWeek, played) => {
    expect(matchFacts(match('Tile Trip', { minutesThisWeek })).played).toBe(played);
  });

  it('leaves out what the Game does not share and the device fact when it plays on neither', () => {
    expect(
      matchFacts(
        match('Tile Trip', { sharedCategories: [], playsOnPhone: false, playsOnPc: false }),
      ),
    ).toEqual({ categories: null, tags: 'Tiles', devices: null, played: null });
    expect(matchFacts(match('Tile Trip', { sharedTags: [] }))).toMatchObject({
      categories: 'Puzzle',
      tags: null,
    });
  });

  it('uses the Game page wording for phone-only and PC-only Games', () => {
    expect(matchFacts(match('Tile Trip', { playsOnPc: false })).devices).toBe('Phone and tablet');
    expect(matchFacts(match('Tile Trip', { playsOnPhone: false })).devices).toBe('PC only');
  });
});

describe('browseMoreLinks', () => {
  it('links every Category of the Game and only its indexable Tags, by their Tag page titles', () => {
    expect(browseMoreLinks(gamesLike([match('Tile Trip')]).game)).toEqual({
      categories: [
        { href: '/category/board-card', slug: 'board-card', name: 'Board & Card' },
        { href: '/category/puzzle', slug: 'puzzle', name: 'Puzzle' },
      ],
      tags: [
        { href: '/tag/relaxing', name: 'Relaxing games' },
        { href: '/tag/tiles', name: 'Tiles games' },
      ],
    });
  });
});
