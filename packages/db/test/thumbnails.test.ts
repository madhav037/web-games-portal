import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { describe, it } from 'node:test';
import { thumbnailFiles, thumbnailKey, thumbnailWidths } from '../src/thumbnails.ts';

const sourceUrl = 'https://static.playgama.com/p-img/pg/mahjong-lines/big_preview/9626?width=448';

describe('thumbnail layout', () => {
  it('keys a copy by slug and the first 16 hex of the source URL hash under v1', () => {
    const hash = createHash('sha256').update(sourceUrl).digest('hex').slice(0, 16);
    assert.equal(thumbnailKey('mahjong-lines', sourceUrl), `thumbnails/v1/mahjong-lines/${hash}`);
  });

  it('changes the key when the source URL changes', () => {
    assert.notEqual(
      thumbnailKey('mahjong-lines', sourceUrl),
      thumbnailKey('mahjong-lines', `${sourceUrl}&v=2`),
    );
  });

  it('lists a WebP file per width and the share JPEG, the largest width last', () => {
    assert.deepEqual(thumbnailWidths, [160, 320, 480, 640, 960, 1280]);
    assert.deepEqual(thumbnailFiles('thumbnails/v1/a/0123456789abcdef'), [
      'thumbnails/v1/a/0123456789abcdef/share.jpg',
      'thumbnails/v1/a/0123456789abcdef/w160.webp',
      'thumbnails/v1/a/0123456789abcdef/w320.webp',
      'thumbnails/v1/a/0123456789abcdef/w480.webp',
      'thumbnails/v1/a/0123456789abcdef/w640.webp',
      'thumbnails/v1/a/0123456789abcdef/w960.webp',
      'thumbnails/v1/a/0123456789abcdef/w1280.webp',
    ]);
  });
});
