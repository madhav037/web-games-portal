import { Injectable } from '@nestjs/common';
import { thumbnailFile, thumbnailWidths } from '@wgp/db';
import { Env } from '../../common/env.js';

export interface StoredArt {
  thumbnailUrl: string;
  thumbnailKey: string | null;
}

export interface ImageFields {
  thumbnailUrl: string;
  thumbnailSrcSet: string | null;
}

export function imageFields(
  publicUrl: string | undefined,
  { thumbnailUrl, thumbnailKey }: StoredArt,
): ImageFields {
  if (!publicUrl || !thumbnailKey) {
    return { thumbnailUrl, thumbnailSrcSet: null };
  }
  const base = publicUrl.replace(/\/+$/, '');
  return {
    thumbnailUrl: `${base}/${thumbnailFile(thumbnailKey, 640)}`,
    thumbnailSrcSet: thumbnailWidths
      .map((width) => `${base}/${thumbnailFile(thumbnailKey, width)} ${width}w`)
      .join(', '),
  };
}

@Injectable()
export class GameImages {
  constructor(private readonly env: Env) {}

  of<Game extends StoredArt>({
    thumbnailUrl,
    thumbnailKey,
    ...game
  }: Game): Omit<Game, keyof StoredArt> & ImageFields {
    return {
      ...game,
      ...imageFields(this.env.THUMBNAIL_PUBLIC_URL, { thumbnailUrl, thumbnailKey }),
    };
  }
}
