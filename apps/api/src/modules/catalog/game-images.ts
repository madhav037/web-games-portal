import { Injectable } from '@nestjs/common';
import { shareImageFile, thumbnailFile, thumbnailWidths } from '@wgp/db';
import { Env } from '../../common/env.js';

export interface WideArt {
  thumbnailUrl: string;
  thumbnailKey: string | null;
}

export interface SquareArt {
  squareThumbnailUrl: string | null;
  squareThumbnailKey: string | null;
}

export type StoredArt = WideArt & SquareArt;

export interface ImageFields {
  thumbnailUrl: string;
  thumbnailSrcSet: string | null;
}

export interface SquareImageFields {
  squareThumbnailUrl: string | null;
  squareThumbnailSrcSet: string | null;
}

const baseOf = (publicUrl: string) => publicUrl.replace(/\/+$/, '');

export function imageFields(
  publicUrl: string | undefined,
  { thumbnailUrl, thumbnailKey }: WideArt,
): ImageFields {
  if (!publicUrl || !thumbnailKey) {
    return { thumbnailUrl, thumbnailSrcSet: null };
  }
  const base = baseOf(publicUrl);
  return {
    thumbnailUrl: `${base}/${thumbnailFile(thumbnailKey, 640)}`,
    thumbnailSrcSet: thumbnailWidths
      .map((width) => `${base}/${thumbnailFile(thumbnailKey, width)} ${width}w`)
      .join(', '),
  };
}

export function squareImageFields(
  publicUrl: string | undefined,
  { squareThumbnailUrl, squareThumbnailKey }: SquareArt,
): SquareImageFields {
  if (squareThumbnailUrl === null) {
    return { squareThumbnailUrl: null, squareThumbnailSrcSet: null };
  }
  const { thumbnailUrl, thumbnailSrcSet } = imageFields(publicUrl, {
    thumbnailUrl: squareThumbnailUrl,
    thumbnailKey: squareThumbnailKey,
  });
  return { squareThumbnailUrl: thumbnailUrl, squareThumbnailSrcSet: thumbnailSrcSet };
}

export function shareImageUrl(
  publicUrl: string | undefined,
  thumbnailKey: string | null,
): string | null {
  if (!publicUrl || !thumbnailKey) return null;
  return `${baseOf(publicUrl)}/${shareImageFile(thumbnailKey)}`;
}

@Injectable()
export class GameImages {
  constructor(private readonly env: Env) {}

  of<Game extends StoredArt>({
    thumbnailUrl,
    thumbnailKey,
    squareThumbnailUrl,
    squareThumbnailKey,
    ...game
  }: Game): Omit<Game, keyof StoredArt> & ImageFields & SquareImageFields {
    return {
      ...game,
      ...imageFields(this.env.THUMBNAIL_PUBLIC_URL, { thumbnailUrl, thumbnailKey }),
      ...squareImageFields(this.env.THUMBNAIL_PUBLIC_URL, {
        squareThumbnailUrl,
        squareThumbnailKey,
      }),
    };
  }

  wide<Game extends WideArt>({
    thumbnailUrl,
    thumbnailKey,
    ...game
  }: Game): Omit<Game, keyof WideArt> & ImageFields {
    return {
      ...game,
      ...imageFields(this.env.THUMBNAIL_PUBLIC_URL, { thumbnailUrl, thumbnailKey }),
    };
  }

  shareImageUrl(thumbnailKey: string | null): string | null {
    return shareImageUrl(this.env.THUMBNAIL_PUBLIC_URL, thumbnailKey);
  }
}
