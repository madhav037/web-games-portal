import { describe, expect, it } from 'vitest';
import {
  gameSitemap,
  gamesLikeCopy,
  gamesLikeSitemap,
  pageSitemap,
  isIndexableTag,
  pageMetadata,
  robotsRules,
  siteMetadata,
  sitemapIndex,
} from './seo';

const listing = {
  path: '/category/puzzle',
  title: 'Puzzle games: play free on Playnest',
  description: 'Play puzzle games free.',
};

describe('robots.txt rules', () => {
  it('shuts every crawler out while indexing is off', () => {
    expect(robotsRules(false)).toEqual({ rules: [{ userAgent: '*', disallow: '/' }] });
  });

  it('lets every crawler in but the admin pages, Surprise me, room pages, friends pages and the Swipe feed, names the AI search crawlers and points at the sitemap while indexing is on', () => {
    expect(robotsRules(true, 'https://games.example.com')).toEqual({
      rules: [
        {
          userAgent: '*',
          allow: '/',
          disallow: ['/admin', '/surprise', '/r/', '/friends', '/f/', '/swipe'],
        },
        {
          userAgent: ['OAI-SearchBot', 'ChatGPT-User', 'PerplexityBot', 'ClaudeBot', 'Applebot'],
          allow: '/',
          disallow: ['/admin', '/surprise', '/r/', '/friends', '/f/', '/swipe'],
        },
      ],
      sitemap: 'https://games.example.com/sitemap.xml',
    });
  });
});

describe('site-wide metadata', () => {
  it('resolves every relative URL against the site address, not the request host', () => {
    expect(siteMetadata('https://games.example.com', true).metadataBase).toEqual(
      new URL('https://games.example.com'),
    );
  });

  it('gives pages without metadata of their own, such as not-found, the default card', () => {
    const metadata = siteMetadata('https://games.example.com', true);

    expect(metadata.openGraph?.images).toEqual([
      expect.objectContaining({ url: '/social-card.png' }),
    ]);
    expect(metadata.twitter?.images).toEqual([
      expect.objectContaining({ url: '/social-card.png' }),
    ]);
  });

  it('keeps every page out of the index while indexing is off', () => {
    expect(siteMetadata('https://games.example.com', false).robots).toEqual({
      index: false,
      follow: false,
    });
  });
});

describe('page metadata', () => {
  it('names the bare page path as canonical and as the preview card URL', () => {
    const metadata = pageMetadata(listing, true);

    expect(metadata.alternates?.canonical).toBe('/category/puzzle');
    expect(metadata.openGraph?.url).toBe('/category/puzzle');
  });

  it('gives a page without its own picture the default card on Open Graph and Twitter', () => {
    const metadata = pageMetadata(listing, true);

    expect(metadata.openGraph).toMatchObject({
      title: listing.title,
      description: listing.description,
      siteName: 'Playnest',
      images: [{ url: '/social-card.png', width: 1200, height: 630 }],
    });
    expect(metadata.twitter).toMatchObject({
      card: 'summary_large_image',
      title: listing.title,
      description: listing.description,
      images: [{ url: '/social-card.png' }],
    });
  });

  it('uses the page picture when it has one', () => {
    const metadata = pageMetadata({ ...listing, image: 'https://cdn.example.com/chess.png' }, true);

    expect(metadata.openGraph?.images).toEqual([
      { url: 'https://cdn.example.com/chess.png', alt: listing.title },
    ]);
    expect(metadata.twitter?.images).toEqual([
      { url: 'https://cdn.example.com/chess.png', alt: listing.title },
    ]);
  });

  it('lets a page be indexed while indexing is on', () => {
    expect(pageMetadata(listing, true).robots).toEqual({ index: true, follow: true });
  });

  it('keeps a thin page out of the index but follows its links while indexing is on', () => {
    expect(pageMetadata({ ...listing, indexable: false }, true).robots).toEqual({
      index: false,
      follow: true,
    });
  });

  it('keeps every page out of the index while indexing is off', () => {
    expect(pageMetadata(listing, false).robots).toEqual({ index: false, follow: false });
    expect(pageMetadata({ ...listing, indexable: false }, false).robots).toEqual({
      index: false,
      follow: false,
    });
  });
});

describe('Tag pages', () => {
  it('keeps a Tag with fewer than 3 active Games out of the index', () => {
    expect(isIndexableTag({ gameCount: 0 })).toBe(false);
    expect(isIndexableTag({ gameCount: 2 })).toBe(false);
  });

  it('lets a Tag with 3 or more active Games be indexed', () => {
    expect(isIndexableTag({ gameCount: 3 })).toBe(true);
    expect(isIndexableTag({ gameCount: 40 })).toBe(true);
  });
});

describe('sitemaps', () => {
  const siteUrl = 'https://games.example.com';

  it('lists each Game the API returned at its absolute URL with its last change', () => {
    const games = [
      { slug: 'master-chess', updatedAt: '2026-12-01T08:00:00.000Z' },
      { slug: 'bubble-pop', updatedAt: '2026-11-20T10:30:00.000Z' },
    ];

    expect(gameSitemap(games, siteUrl)).toEqual([
      {
        url: 'https://games.example.com/game/master-chess',
        lastModified: '2026-12-01T08:00:00.000Z',
      },
      {
        url: 'https://games.example.com/game/bubble-pop',
        lastModified: '2026-11-20T10:30:00.000Z',
      },
    ]);
  });

  it('lists each indexable Games like page at its absolute URL, without a last change', () => {
    const pages = [
      { slug: 'tile-valley', updatedAt: '2026-12-01T08:00:00.000Z' },
      { slug: 'master-chess', updatedAt: '2026-11-20T10:30:00.000Z' },
    ];

    expect(gamesLikeSitemap(pages, siteUrl)).toEqual([
      { url: 'https://games.example.com/games-like/tile-valley' },
      { url: 'https://games.example.com/games-like/master-chess' },
    ]);
  });

  it('lists home, browse, the two-player page, every Category and only the Tags with enough Games', () => {
    const categories = [{ slug: 'puzzle' }, { slug: 'action' }];
    const tags = [
      { slug: 'casual', gameCount: 4 },
      { slug: 'relaxing', gameCount: 2 },
      { slug: 'chess', gameCount: 3 },
    ];

    expect(pageSitemap(categories, tags, siteUrl).map(({ url }) => url)).toEqual([
      'https://games.example.com',
      'https://games.example.com/browse',
      'https://games.example.com/two-player',
      'https://games.example.com/category/puzzle',
      'https://games.example.com/category/action',
      'https://games.example.com/tag/casual',
      'https://games.example.com/tag/chess',
    ]);
  });

  it('leaves the Legal pages out while they are a draft', () => {
    const urls = pageSitemap([], [], siteUrl, true).map(({ url }) => url);
    expect(urls).not.toContain('https://games.example.com/privacy');
    expect(urls).not.toContain('https://games.example.com/terms');
    expect(urls).not.toContain('https://games.example.com/contact');
  });

  it('lists the Legal pages once the draft ends', () => {
    expect(pageSitemap([], [], siteUrl, false).map(({ url }) => url)).toEqual([
      'https://games.example.com',
      'https://games.example.com/browse',
      'https://games.example.com/two-player',
      'https://games.example.com/privacy',
      'https://games.example.com/terms',
      'https://games.example.com/contact',
    ]);
  });

  it('points one index at the Games, pages and Games like sitemaps', () => {
    expect(sitemapIndex(siteUrl)).toBe(`<?xml version="1.0" encoding="UTF-8"?>
<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
<sitemap><loc>https://games.example.com/sitemaps/games/sitemap.xml</loc></sitemap>
<sitemap><loc>https://games.example.com/sitemaps/pages/sitemap.xml</loc></sitemap>
<sitemap><loc>https://games.example.com/sitemaps/games-like/sitemap.xml</loc></sitemap>
</sitemapindex>
`);
  });
});

describe('Games like pages', () => {
  const game = { title: 'Tile Valley' };
  const listed = (...titles: string[]) => titles.map((title) => ({ title }));

  it('counts the Games shown in the title and names the first three in the description', () => {
    expect(
      gamesLikeCopy({ game, games: listed('Zen Tiles', 'Mahjong Club', 'Tile Trip', 'Gem Drop') }),
    ).toEqual({
      title: 'Games like Tile Valley: 4 free games to play now on Playnest',
      description:
        'Like Tile Valley? Try Zen Tiles, Mahjong Club, Tile Trip and more free games in your browser on Playnest. No downloads, no sign-up.',
    });
  });

  it('promises no more Games than it has when three or fewer are shown', () => {
    expect(gamesLikeCopy({ game, games: listed('Zen Tiles') })).toEqual({
      title: 'Games like Tile Valley: 1 free game to play now on Playnest',
      description:
        'Like Tile Valley? Try Zen Tiles, free in your browser on Playnest. No downloads, no sign-up.',
    });
    expect(gamesLikeCopy({ game, games: listed('Zen Tiles', 'Gem Drop') }).description).toBe(
      'Like Tile Valley? Try Zen Tiles and Gem Drop, free in your browser on Playnest. No downloads, no sign-up.',
    );
  });
});
