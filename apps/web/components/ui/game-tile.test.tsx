import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { GameTile, type TileGame } from './game-tile';

const wide = 'https://static.playgama.com/game-1/big-preview/art';
const square = 'https://static.playgama.com/game-1/icon/art';

function artOf(game: TileGame, look?: 'grid' | 'next' | 'quick' | 'square' | 'mosaic'): string {
  const html = renderToStaticMarkup(<GameTile game={game} sizes="100px" look={look} />);
  return /<img[^>]* src="([^"]*)"/.exec(html)?.[1] ?? '';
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
});
