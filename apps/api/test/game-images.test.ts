import { describe, expect, it } from 'vitest';
import { loadEnv } from '../src/common/env.js';
import {
  imageFields,
  shareImageUrl,
  squareImageFields,
} from '../src/modules/catalog/game-images.js';

const feedArt = 'https://static.playgama.com/p-img/alpha/big.png?width=448';
const key = 'thumbnails/v1/alpha/0123456789abcdef';
const base = 'https://cdn.example.com';

describe('image fields', () => {
  it('serves our 640 px copy and a srcset of every width when the setting and the key are there', () => {
    expect(imageFields(base, { thumbnailUrl: feedArt, thumbnailKey: key })).toEqual({
      thumbnailUrl: `${base}/${key}/w640.webp`,
      thumbnailSrcSet: [160, 320, 480, 640, 960, 1280]
        .map((width) => `${base}/${key}/w${width}.webp ${width}w`)
        .join(', '),
    });
  });

  it("serves the Feed's art and no srcset without a key or without the setting", () => {
    const feedOnly = { thumbnailUrl: feedArt, thumbnailSrcSet: null };
    expect(imageFields(base, { thumbnailUrl: feedArt, thumbnailKey: null })).toEqual(feedOnly);
    expect(imageFields(undefined, { thumbnailUrl: feedArt, thumbnailKey: key })).toEqual(feedOnly);
  });

  it("serves square art's copy by the same rule, and null when a Game has no square art", () => {
    const squareArt = 'https://static.playgama.com/p-img/alpha/square.png';
    expect(
      squareImageFields(base, { squareThumbnailUrl: squareArt, squareThumbnailKey: key }),
    ).toEqual({
      squareThumbnailUrl: `${base}/${key}/w640.webp`,
      squareThumbnailSrcSet: expect.stringContaining(`${base}/${key}/w1280.webp 1280w`),
    });
    expect(
      squareImageFields(undefined, { squareThumbnailUrl: squareArt, squareThumbnailKey: key }),
    ).toEqual({ squareThumbnailUrl: squareArt, squareThumbnailSrcSet: null });
    expect(squareImageFields(base, { squareThumbnailUrl: null, squareThumbnailKey: null })).toEqual(
      { squareThumbnailUrl: null, squareThumbnailSrcSet: null },
    );
  });

  it('serves our share.jpg only with the setting and a key', () => {
    expect(shareImageUrl(`${base}/`, key)).toBe(`${base}/${key}/share.jpg`);
    expect(shareImageUrl(base, null)).toBeNull();
    expect(shareImageUrl(undefined, key)).toBeNull();
  });

  it('takes THUMBNAIL_PUBLIC_URL as an optional http(s) URL, empty meaning unset', () => {
    const required = {
      PORT: '3001',
      DATABASE_URL: 'postgresql://wgp:wgp@localhost:5432/wgp',
      REDIS_URL: 'redis://localhost:6379',
      WEB_ORIGIN: 'http://localhost:3000',
    };
    expect(loadEnv(required).THUMBNAIL_PUBLIC_URL).toBeUndefined();
    expect(loadEnv({ ...required, THUMBNAIL_PUBLIC_URL: '' }).THUMBNAIL_PUBLIC_URL).toBeUndefined();
    expect(loadEnv({ ...required, THUMBNAIL_PUBLIC_URL: `${base}/` }).THUMBNAIL_PUBLIC_URL).toBe(
      `${base}/`,
    );
    expect(() => loadEnv({ ...required, THUMBNAIL_PUBLIC_URL: 'cdn.example.com' })).toThrow(
      /^Invalid environment variables[^\n]*\n {2}THUMBNAIL_PUBLIC_URL: [^\n]*$/,
    );
  });
});
