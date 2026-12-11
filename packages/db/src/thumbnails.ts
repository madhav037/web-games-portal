import { createHash } from 'node:crypto';

export const thumbnailWidths = [160, 320, 480, 640, 960, 1280] as const;

export type ThumbnailWidth = (typeof thumbnailWidths)[number];

export function thumbnailKey(slug: string, sourceUrl: string): string {
  const hash = createHash('sha256').update(sourceUrl).digest('hex').slice(0, 16);
  return `thumbnails/v1/${slug}/${hash}`;
}

export function thumbnailFile(key: string, width: ThumbnailWidth): string {
  return `${key}/w${width}.webp`;
}

export function shareImageFile(key: string): string {
  return `${key}/share.jpg`;
}

export function thumbnailFiles(key: string): string[] {
  return [shareImageFile(key), ...thumbnailWidths.map((width) => thumbnailFile(key, width))];
}
