import type { GameDetail } from '@wgp/api-contract';
import { describe, expect, it } from 'vitest';
import {
  breadcrumbs,
  gameList,
  gamePageGraph,
  listingPageGraph,
  siteIdentity,
  videoGame,
} from './structured-data';

const site = 'https://games.example.com';

const chess: GameDetail = {
  slug: 'master-chess',
  title: 'Master Chess',
  embedUrl: 'https://playgama.com/export/game/master-chess',
  thumbnailUrl: 'https://static.playgama.com/master-chess/preview.webp',
  squareThumbnailUrl: null,
  publishedAt: '2026-11-01T00:00:00.000Z',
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
};

describe('a Game described as a VideoGame', () => {
  it('names, describes, links and pictures the Game on the site address, free to play', () => {
    expect(videoGame(chess, site)).toEqual({
      '@type': 'VideoGame',
      name: 'Master Chess',
      description: 'Classic chess against the computer.',
      url: 'https://games.example.com/game/master-chess',
      image: 'https://static.playgama.com/master-chess/preview.webp',
      genre: ['Strategy', 'Puzzle'],
      gamePlatform: 'Web browser',
      applicationCategory: 'Game',
      isAccessibleForFree: true,
    });
  });

  it('leaves the description out when the Game has none', () => {
    expect(videoGame({ ...chess, description: null }, site)).not.toHaveProperty('description');
  });
});

describe('the breadcrumb trail', () => {
  it('lists each step from home with its position and absolute URL', () => {
    expect(
      breadcrumbs(
        [
          { name: 'Strategy', path: '/category/strategy' },
          { name: 'Master Chess', path: '/game/master-chess' },
        ],
        site,
      ),
    ).toEqual({
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Home', item: 'https://games.example.com' },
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
});

describe('the listed Games as an ItemList', () => {
  it('lists each Game by position, name and absolute URL', () => {
    const tile = { ...chess, slug: 'tile-valley', title: 'Tile Valley' };

    expect(gameList([chess, tile], site)).toEqual({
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
});

describe('the site described on home', () => {
  it('names the Organization behind the site with its URL and icon as the logo', () => {
    expect(siteIdentity(site)).toContainEqual({
      '@type': 'Organization',
      name: 'Playnest',
      url: 'https://games.example.com',
      logo: 'https://games.example.com/icon/512',
    });
  });

  it('names the WebSite and how to search it, keeping the search placeholder intact', () => {
    expect(siteIdentity(site)).toContainEqual({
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

const trailOf = (graph: { '@type': string }[]) =>
  graph.find((node) => node['@type'] === 'BreadcrumbList');

describe('a Game page graph', () => {
  it('describes the Game and trails Home, its most specific Category, then the Game', () => {
    const graph = gamePageGraph(chess, site);

    expect(graph).toContainEqual(videoGame(chess, site));
    expect(trailOf(graph)).toEqual(
      breadcrumbs(
        [
          { name: 'Strategy', path: '/category/strategy' },
          { name: 'Master Chess', path: '/game/master-chess' },
        ],
        site,
      ),
    );
  });

  it('trails Home then the Game when the Game has no Category', () => {
    expect(trailOf(gamePageGraph({ ...chess, categories: [] }, site))).toEqual(
      breadcrumbs([{ name: 'Master Chess', path: '/game/master-chess' }], site),
    );
  });
});

describe('a Category or Tag page graph', () => {
  const games = Array.from({ length: 60 }, (_, index) => ({
    slug: `game-${index + 1}`,
    title: `Game ${index + 1}`,
  }));

  it('trails Home then the listing, and lists only the first page of Games like the canonical listing', () => {
    const graph = listingPageGraph({ name: 'Puzzle', path: '/category/puzzle' }, games, site);

    expect(trailOf(graph)).toEqual(
      breadcrumbs([{ name: 'Puzzle', path: '/category/puzzle' }], site),
    );
    expect(graph).toContainEqual(gameList(games.slice(0, 48), site));
  });
});
