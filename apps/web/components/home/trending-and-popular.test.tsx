import type { RankedGame } from '@wgp/api-contract';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { TrendingAndPopular } from './trending-and-popular';

function ranked(count: number, prefix: string): RankedGame[] {
  return Array.from({ length: count }, (_, index) => ({
    slug: `${prefix}-${index}`,
    title: `${prefix} ${index}`,
    embedUrl: `https://playgama.com/export/game/${prefix}-${index}`,
    thumbnailUrl: `https://static.playgama.com/${prefix}-${index}.png`,
    thumbnailSrcSet: null,
    squareThumbnailSrcSet: null,
    publishedAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
    featured: false,
    plays: 1380 + index,
    minutes: 4000,
  }));
}

const render = (trending: RankedGame[], popular: RankedGame[]) =>
  renderToStaticMarkup(
    <TrendingAndPopular
      trending={trending}
      popular={popular}
      now={Date.parse('2026-12-19T00:00:00.000Z')}
    />,
  );

describe('TrendingAndPopular', () => {
  it('labels each row by its heading and gives the real total plays of its Games in its window', () => {
    const html = render(ranked(4, 'hot'), ranked(9, 'top'));

    expect(html).toContain('aria-labelledby="trending"');
    expect(html).toContain('<h2 id="trending"');
    expect(html).toContain('These games: 5,526 plays in the last 2 days');
    expect(html).toContain('aria-labelledby="popular"');
    expect(html).toContain('<h2 id="popular"');
    expect(html).toContain('These games: 12,456 plays in the last 7 days');
  });

  it('shows each Game as a mosaic tile with no play count on it', () => {
    const html = render([], ranked(9, 'top'));

    expect(html).toMatch(/<a [^>]*href="\/game\/top-0"/);
    expect(html.match(/href="\/game\//g)).toHaveLength(9);
    expect(html).toContain('data-big="true"');
    expect(html).not.toMatch(/<a [^>]*>(?:(?!<\/a>).)*plays/);
  });

  it('renders nothing when neither ranking has Games', () => {
    expect(render([], [])).toBe('');
  });

  it('leaves out a row with fewer than 4 Games and keeps the other', () => {
    const html = render(ranked(3, 'hot'), ranked(4, 'top'));

    expect(html).not.toContain('id="trending"');
    expect(html).toContain('id="popular"');
    expect(render(ranked(3, 'hot'), ranked(2, 'top'))).toBe('');
  });
});
