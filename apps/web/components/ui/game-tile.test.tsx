import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { GameTile, type TileGame } from './game-tile';

const wide = 'https://static.playgama.com/game-1/big-preview/art';
const square = 'https://static.playgama.com/game-1/icon/art';

type Look = 'grid' | 'next' | 'quick' | 'square' | 'mosaic';

function imgOf(game: TileGame, look?: Look): Record<string, string> {
  const html = renderToStaticMarkup(<GameTile game={game} sizes="100px" look={look} />);
  const img = /<img[^>]*>/.exec(html)?.[0] ?? '';
  return Object.fromEntries(
    [...img.matchAll(/ ([a-zA-Z]+)="([^"]*)"/g)].map(([, name, value]) => [name, value]),
  );
}

function artOf(game: TileGame, look?: Look): string {
  return imgOf(game, look).src ?? '';
}

describe('the art a Game tile shows', () => {
  const game = { slug: 'game-1', title: 'Game 1', thumbnailUrl: wide, squareThumbnailUrl: square };

  it.each(['grid', 'square', 'mosaic'] as const)('uses the square art in the %s look', (look) => {
    expect(artOf(game, look)).toBe(square);
  });

  it.each(['next', 'quick'] as const)('keeps the 16:9 art in the wide %s look', (look) => {
    expect(artOf(game, look)).toBe(wide);
  });

  it('falls back to the 16:9 art when a Game has no square art, or was stored before it', () => {
    expect(artOf({ ...game, squareThumbnailUrl: null })).toBe(wide);
    expect(artOf({ slug: 'game-1', title: 'Game 1', thumbnailUrl: wide })).toBe(wide);
  });

  it('renders our srcset with sizes when the API sent one', () => {
    const ours = 'http://127.0.0.1:3007/thumbnails/thumbnails/v1/game-1/0123456789abcdef';
    const srcSet = `${ours}/w160.webp 160w, ${ours}/w640.webp 640w`;
    expect(
      imgOf({ ...game, thumbnailUrl: `${ours}/w640.webp`, thumbnailSrcSet: srcSet }, 'next'),
    ).toMatchObject({ src: `${ours}/w640.webp`, srcSet: srcSet, sizes: '100px' });
  });

  it('renders our square srcset with sizes in a square look', () => {
    const ours = 'http://127.0.0.1:3007/thumbnails/thumbnails/v1/game-1/fedcba9876543210';
    const srcSet = `${ours}/w160.webp 160w, ${ours}/w640.webp 640w`;
    expect(
      imgOf(
        { ...game, squareThumbnailUrl: `${ours}/w640.webp`, squareThumbnailSrcSet: srcSet },
        'square',
      ),
    ).toMatchObject({ src: `${ours}/w640.webp`, srcSet: srcSet, sizes: '100px' });
  });

  it("keeps the Playgama width rewrite for the Feed's art", () => {
    expect(imgOf({ ...game, thumbnailSrcSet: null }, 'next').srcSet).toBe(
      [160, 240, 320, 384, 448].map((width) => `${wide}?width=${width} ${width}w`).join(', '),
    );
  });
});
