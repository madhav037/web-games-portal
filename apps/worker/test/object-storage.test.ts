import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { type FakeS3, startFakeS3 } from '../../../infra/ci/fake-s3.mjs';
import { S3ObjectStorage } from '../src/thumbnails/object-storage.js';

describe('S3ObjectStorage', () => {
  let fakeS3: FakeS3;
  let storage: S3ObjectStorage;
  const options = {
    contentType: 'image/webp',
    cacheControl: 'public, max-age=31536000, immutable',
  };

  beforeAll(async () => {
    fakeS3 = await startFakeS3();
    storage = new S3ObjectStorage({
      endpoint: `${fakeS3.url}/`,
      bucket: 'thumbnails',
      accessKeyId: 'test-access-key-id',
      secretAccessKey: 'test-secret-access-key',
      region: 'auto',
    });
  });

  afterAll(async () => {
    await fakeS3?.stop();
  });

  it('puts an object path-style with its content type and Cache-Control, then finds it', async () => {
    const body = new Uint8Array([1, 2, 3]);
    expect(await storage.head('thumbnails/v1/a/0123/w160.webp')).toBe(false);

    await storage.put('thumbnails/v1/a/0123/w160.webp', body, options);

    expect(await storage.head('thumbnails/v1/a/0123/w160.webp')).toBe(true);
    const stored = fakeS3.objects.get('thumbnails/thumbnails/v1/a/0123/w160.webp');
    expect(stored).toEqual({
      body: Buffer.from(body),
      contentType: 'image/webp',
      cacheControl: 'public, max-age=31536000, immutable',
    });
    const served = await fetch(`${fakeS3.url}/thumbnails/thumbnails/v1/a/0123/w160.webp`);
    expect(served.headers.get('cache-control')).toBe('public, max-age=31536000, immutable');
  });

  it('rejects when storage answers 500, once, with no retry of its own', async () => {
    fakeS3.failNext(1);

    await expect(
      storage.put('thumbnails/v1/b/0123/w160.webp', new Uint8Array([1]), options),
    ).rejects.toThrow('HTTP 500');
    expect(await storage.head('thumbnails/v1/b/0123/w160.webp')).toBe(false);
  });

  it('needs signed writes, which the fake refuses without a signature', async () => {
    const unsigned = await fetch(`${fakeS3.url}/thumbnails/x`, { method: 'PUT', body: 'x' });
    expect(unsigned.status).toBe(403);
  });
});
