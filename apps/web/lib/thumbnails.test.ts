import { describe, expect, it } from 'vitest';
import { gameArt } from './thumbnails';

const feedWide = 'https://static.playgama.com/game-1/big-preview/art';
const feedSquare = 'https://static.playgama.com/game-1/icon/art';
const ours = 'http://127.0.0.1:3007/thumbnails/thumbnails/v1/game-1/0123456789abcdef';
const ourSrcSet = `${ours}/w160.webp 160w, ${ours}/w640.webp 640w`;

const playgamaWidths = (url: string) =>
  [160, 240, 320, 384, 448].map((width) => `${url}?width=${width} ${width}w`).join(', ');

describe('gameArt', () => {
  const game = {
    thumbnailUrl: `${ours}/w640.webp`,
    thumbnailSrcSet: ourSrcSet,
    squareThumbnailUrl: feedSquare,
  };

  it('uses our srcset for the wide art when the API sent one', () => {
    expect(gameArt(game)).toEqual({ src: `${ours}/w640.webp`, srcSet: ourSrcSet });
  });

  it("falls back to the Playgama width rewrite for the Feed's own art", () => {
    expect(gameArt({ thumbnailUrl: feedWide, thumbnailSrcSet: null })).toEqual({
      src: feedWide,
      srcSet: playgamaWidths(feedWide),
    });
    expect(gameArt({ thumbnailUrl: feedWide })).toEqual({
      src: feedWide,
      srcSet: playgamaWidths(feedWide),
    });
    expect(gameArt(game, { square: true })).toEqual({
      src: feedSquare,
      srcSet: playgamaWidths(feedSquare),
    });
  });

  it('uses the wide art and its srcset for a square spot when there is no square art', () => {
    expect(gameArt({ ...game, squareThumbnailUrl: null }, { square: true })).toEqual({
      src: `${ours}/w640.webp`,
      srcSet: ourSrcSet,
    });
  });

  it('gives just the src for art that is not a URL', () => {
    expect(gameArt({ thumbnailUrl: 'not a url' })).toEqual({ src: 'not a url', srcSet: undefined });
  });
});
