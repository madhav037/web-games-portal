import { describe, expect, it } from 'vitest';
import { loadEnv } from '../src/common/env.js';
import { imageFields } from '../src/modules/catalog/game-images.js';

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
