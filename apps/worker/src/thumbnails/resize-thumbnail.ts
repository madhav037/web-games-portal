import { type ThumbnailWidth, thumbnailWidths } from '@wgp/db';
import sharp, { type Sharp } from 'sharp';

const webpQuality = 75;
const shareWidth = 1200;
const shareQuality = 80;

export interface ResizedThumbnail {
  widths: { width: ThumbnailWidth; body: Buffer }[];
  share: Buffer;
}

function resized(source: Uint8Array, width: number): Sharp {
  return sharp(source).resize({ width, fit: 'inside', withoutEnlargement: true });
}

export async function resizeThumbnail(source: Uint8Array): Promise<ResizedThumbnail> {
  const [widths, share] = await Promise.all([
    Promise.all(
      thumbnailWidths.map(async (width) => ({
        width,
        body: await resized(source, width).webp({ quality: webpQuality }).toBuffer(),
      })),
    ),
    resized(source, shareWidth).jpeg({ quality: shareQuality }).toBuffer(),
  ]);
  return { widths, share };
}
