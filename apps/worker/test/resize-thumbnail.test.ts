import { thumbnailWidths } from '@wgp/db';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { resizeThumbnail } from '../src/thumbnails/resize-thumbnail.js';

function image(width: number, height: number): Promise<Buffer> {
  return sharp({ create: { width, height, channels: 3, background: '#3366cc' } })
    .withExif({ IFD0: { Copyright: 'Feed art' } })
    .png()
    .toBuffer();
}

describe('resizeThumbnail', () => {
  it('turns a 2000 px image into six WebP widths and a 1200 px JPEG, without metadata', async () => {
    const { widths, share } = await resizeThumbnail(await image(2000, 1125));

    expect(widths.map(({ width }) => width)).toEqual([...thumbnailWidths]);
    for (const { width, body } of widths) {
      const metadata = await sharp(body).metadata();
      expect(metadata).toMatchObject({
        format: 'webp',
        width,
        height: Math.round((width * 9) / 16),
      });
      expect(metadata.exif).toBeUndefined();
    }
    expect(await sharp(share).metadata()).toMatchObject({
      format: 'jpeg',
      width: 1200,
      height: 675,
    });
  });

  it('never enlarges a 300 px image, still writing a file for every width', async () => {
    const { widths, share } = await resizeThumbnail(await image(300, 200));

    expect(widths).toHaveLength(thumbnailWidths.length);
    for (const { width, body } of widths) {
      expect((await sharp(body).metadata()).width).toBe(Math.min(width, 300));
    }
    expect((await sharp(share).metadata()).width).toBe(300);
  });

  it('rejects bytes that are not an image', async () => {
    await expect(resizeThumbnail(Buffer.from('<!doctype html>'))).rejects.toThrow();
  });
});
