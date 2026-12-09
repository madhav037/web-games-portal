import { describe, expect, it } from 'vitest';
import { isIndexableTag, pageMetadata, robotsRules, siteMetadata } from './seo';

const listing = {
  path: '/category/puzzle',
  title: 'Puzzle games: play free on Playnest',
  description: 'Play puzzle games free.',
};

describe('robots.txt rules', () => {
  it('shuts every crawler out while indexing is off', () => {
    expect(robotsRules(false)).toEqual({ rules: [{ userAgent: '*', disallow: '/' }] });
  });

  it('lets every crawler in and names the AI search crawlers while indexing is on', () => {
    expect(robotsRules(true)).toEqual({
      rules: [
        { userAgent: '*', allow: '/' },
        {
          userAgent: ['OAI-SearchBot', 'ChatGPT-User', 'PerplexityBot', 'ClaudeBot', 'Applebot'],
          allow: '/',
        },
      ],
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
