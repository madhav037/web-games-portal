import type { GameDetail } from '@wgp/api-contract';
import { describe, expect, it } from 'vitest';
import { gamePageGraph, homePageGraph, listingPageGraph } from './structured-data';

const site = 'https://games.example.com';

const chess: GameDetail = {
  slug: 'master-chess',
  title: 'Master Chess',
  embedUrl: 'https://playgama.com/export/game/master-chess',
  thumbnailUrl: 'https://static.playgama.com/master-chess/preview.webp',
  thumbnailSrcSet: null,
  squareThumbnailUrl: null,
  squareThumbnailSrcSet: null,
  shareImageUrl: null,
  publishedAt: '2026-11-01T00:00:00.000Z',
  updatedAt: '2026-11-02T00:00:00.000Z',
  featured: false,
  description: 'Classic chess against the computer.',
  howToPlay: 'Move the pieces.',
  orientation: 'landscape',
  playsOnPhone: true,
  playsOnPc: true,
  hasInGamePurchases: false,
  categories: [
    { slug: 'strategy', name: 'Strategy' },
    { slug: 'puzzle', name: 'Puzzle' },
  ],
  likedPercent: null,
  hasGamesLikePage: false,
};

describe('personal data', () => {
  it('stays out: each page graph holds only the nodes below, built from catalog data alone', () => {
    const types = (graph: { '@type': string }[]) => graph.map((node) => node['@type']);

    expect(types(gamePageGraph(chess, site))).toEqual(['VideoGame', 'BreadcrumbList']);
    expect(types(listingPageGraph({ name: 'Puzzle', path: '/category/puzzle' }, [], site))).toEqual(
      ['BreadcrumbList', 'ItemList'],
    );
    expect(types(homePageGraph(site))).toEqual(['Organization', 'WebSite']);
  });
});

const home = { '@type': 'ListItem', position: 1, name: 'Home', item: 'https://games.example.com' };

describe('the Game page graph', () => {
  it('describes the Game as a free VideoGame on the site address, with its Categories as genres', () => {
    expect(gamePageGraph(chess, site)).toContainEqual({
      '@type': 'VideoGame',
      name: 'Master Chess',
      description: 'Classic chess against the computer.',
      url: 'https://games.example.com/game/master-chess',
      image: 'https://static.playgama.com/master-chess/preview.webp?width=1200',
      genre: ['Strategy', 'Puzzle'],
      gamePlatform: 'Web browser',
      applicationCategory: 'GameApplication',
      isAccessibleForFree: true,
    });
  });

  it('leaves the description out when the Game has none', () => {
    const [game] = gamePageGraph({ ...chess, description: null }, site);

    expect(game).not.toHaveProperty('description');
  });

  it('trails Home, the most specific Category, then the Game', () => {
    expect(gamePageGraph(chess, site)).toContainEqual({
      '@type': 'BreadcrumbList',
      itemListElement: [
        home,
        {
          '@type': 'ListItem',
          position: 2,
          name: 'Strategy',
          item: 'https://games.example.com/category/strategy',
        },
        {
          '@type': 'ListItem',
          position: 3,
          name: 'Master Chess',
          item: 'https://games.example.com/game/master-chess',
        },
      ],
    });
  });

  it('trails Home then the Game when the Game has no Category', () => {
    expect(gamePageGraph({ ...chess, categories: [] }, site)).toContainEqual({
      '@type': 'BreadcrumbList',
      itemListElement: [
        home,
        {
          '@type': 'ListItem',
          position: 2,
          name: 'Master Chess',
          item: 'https://games.example.com/game/master-chess',
        },
      ],
    });
  });
});

describe('the Category or Tag page graph', () => {
  const puzzle = { name: 'Puzzle', path: '/category/puzzle' };

  it('trails Home then the listing', () => {
    expect(listingPageGraph(puzzle, [], site)).toContainEqual({
      '@type': 'BreadcrumbList',
      itemListElement: [
        home,
        {
          '@type': 'ListItem',
          position: 2,
          name: 'Puzzle',
          item: 'https://games.example.com/category/puzzle',
        },
      ],
    });
  });

  it('lists each Game by position, name and absolute URL', () => {
    const tile = { slug: 'tile-valley', title: 'Tile Valley' };

    expect(listingPageGraph(puzzle, [chess, tile], site)).toContainEqual({
      '@type': 'ItemList',
      itemListElement: [
        {
          '@type': 'ListItem',
          position: 1,
          name: 'Master Chess',
          url: 'https://games.example.com/game/master-chess',
        },
        {
          '@type': 'ListItem',
          position: 2,
          name: 'Tile Valley',
          url: 'https://games.example.com/game/tile-valley',
        },
      ],
    });
  });

  it('lists only the first 48 Games, as the canonical listing shows them', () => {
    const games = Array.from({ length: 60 }, (_, index) => ({
      slug: `game-${index + 1}`,
      title: `Game ${index + 1}`,
    }));
    const [, list] = listingPageGraph(puzzle, games, site);

    expect(list?.itemListElement).toHaveLength(48);
    expect(list?.itemListElement.at(-1)).toMatchObject({ position: 48, name: 'Game 48' });
  });
});

describe('the Games like page graph', () => {
  it('trails Home, the Game, then its Games like page, and lists the Games shown', () => {
    const trail = [
      { name: 'Master Chess', path: '/game/master-chess' },
      { name: 'Games like Master Chess', path: '/games-like/master-chess' },
    ];

    expect(listingPageGraph(trail, [{ slug: 'tile-valley', title: 'Tile Valley' }], site)).toEqual([
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          home,
          {
            '@type': 'ListItem',
            position: 2,
            name: 'Master Chess',
            item: 'https://games.example.com/game/master-chess',
          },
          {
            '@type': 'ListItem',
            position: 3,
            name: 'Games like Master Chess',
            item: 'https://games.example.com/games-like/master-chess',
          },
        ],
      },
      {
        '@type': 'ItemList',
        itemListElement: [
          {
            '@type': 'ListItem',
            position: 1,
            name: 'Tile Valley',
            url: 'https://games.example.com/game/tile-valley',
          },
        ],
      },
    ]);
  });
});

describe('the home page graph', () => {
  it('names the Organization behind the site with its URL and icon as the logo', () => {
    expect(homePageGraph(site)).toContainEqual({
      '@type': 'Organization',
      name: 'Playnest',
      url: 'https://games.example.com',
      logo: 'https://games.example.com/icon/512',
    });
  });

  it('names the WebSite and how to search it, keeping the search placeholder intact', () => {
    expect(homePageGraph(site)).toContainEqual({
      '@type': 'WebSite',
      name: 'Playnest',
      url: 'https://games.example.com',
      potentialAction: {
        '@type': 'SearchAction',
        target: 'https://games.example.com/search?q={search_term_string}',
        'query-input': 'required name=search_term_string',
      },
    });
  });
});
