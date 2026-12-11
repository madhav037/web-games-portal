import type { Game } from '@wgp/api-contract';

export type GameArtFields = Pick<Game, 'thumbnailUrl'> &
  Partial<Pick<Game, 'thumbnailSrcSet' | 'squareThumbnailUrl'>>;

// shortcut: sizes a Feed's own art through Playgama's CDN width parameter, the fallback for Games without a Thumbnail copy
export function thumbnailAt(thumbnailUrl: string, width: number): string | undefined {
  if (!URL.canParse(thumbnailUrl)) return undefined;
  const url = new URL(thumbnailUrl);
  url.searchParams.set('width', String(width));
  return url.href;
}

export function thumbnailSrcSet(
  thumbnailUrl: string,
  widths: number[] = [160, 240, 320, 384, 448],
): string | undefined {
  if (!URL.canParse(thumbnailUrl)) return undefined;
  return widths.map((width) => `${thumbnailAt(thumbnailUrl, width)} ${width}w`).join(', ');
}

export function gameArt(
  game: GameArtFields,
  { square = false }: { square?: boolean } = {},
): { src: string; srcSet: string | undefined } {
  const squareArt = square ? game.squareThumbnailUrl : null;
  if (squareArt) return { src: squareArt, srcSet: thumbnailSrcSet(squareArt) };
  return {
    src: game.thumbnailUrl,
    srcSet: game.thumbnailSrcSet ?? thumbnailSrcSet(game.thumbnailUrl),
  };
}
