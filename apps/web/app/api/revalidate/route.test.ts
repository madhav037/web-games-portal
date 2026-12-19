import { revalidateTag } from 'next/cache';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { POST } from './route';

vi.mock('next/cache', () => ({ revalidateTag: vi.fn() }));

const secret = 'test-revalidate-secret-0123456789abcdef';

function call(authorization?: string, body?: string): Promise<Response> {
  return POST(
    new Request('http://web.test/api/revalidate', {
      method: 'POST',
      headers: authorization === undefined ? {} : { authorization },
      body,
    }),
  );
}

function slugs(count: number): string[] {
  return Array.from({ length: count }, (_, index) => `game-${index}`);
}

describe('POST /api/revalidate', () => {
  beforeEach(() => {
    vi.stubEnv('REVALIDATE_SECRET', secret);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.mocked(revalidateTag).mockClear();
  });

  it('marks the catalog data stale, keeping it, when the bearer secret is right', async () => {
    const response = await call(`Bearer ${secret}`);

    expect(response.status).toBe(200);
    expect(revalidateTag).toHaveBeenCalledExactlyOnceWith('catalog', 'max');
  });

  it.each([
    ['an empty body', ''],
    ['no leftGameSlugs', '{}'],
    ['an empty leftGameSlugs', '{"leftGameSlugs":[]}'],
  ])('only marks the catalog stale for %s', async (_, body) => {
    const response = await call(`Bearer ${secret}`, body);

    expect(response.status).toBe(200);
    expect(revalidateTag).toHaveBeenCalledExactlyOnceWith('catalog', 'max');
  });

  it('expires the cached reads of each Game that left the Catalog and marks the catalog stale', async () => {
    const response = await call(
      `Bearer ${secret}`,
      JSON.stringify({ leftGameSlugs: ['master-chess', 'golf-orbit-2'] }),
    );

    expect(response.status).toBe(200);
    expect(vi.mocked(revalidateTag).mock.calls).toEqual([
      ['catalog', 'max'],
      ['game:master-chess', { expire: 0 }],
      ['game:golf-orbit-2', { expire: 0 }],
    ]);
  });

  it('accepts 1,000 Games that left the Catalog', async () => {
    const response = await call(`Bearer ${secret}`, JSON.stringify({ leftGameSlugs: slugs(1000) }));

    expect(response.status).toBe(200);
    expect(revalidateTag).toHaveBeenCalledTimes(1001);
  });

  it.each([
    ['broken JSON', '{"leftGameSlugs":'],
    ['a JSON array', '["master-chess"]'],
    ['a JSON string', '"master-chess"'],
    ['leftGameSlugs as a string', '{"leftGameSlugs":"master-chess"}'],
    ['a number in leftGameSlugs', '{"leftGameSlugs":[7]}'],
    ['an empty slug', '{"leftGameSlugs":[""]}'],
    ['a slug with capitals', '{"leftGameSlugs":["Master-Chess"]}'],
    ['a slug with a tag separator', '{"leftGameSlugs":["master-chess,catalog"]}'],
    ['a slug with a trailing dash', '{"leftGameSlugs":["master-chess-"]}'],
    ['a 201-character slug', JSON.stringify({ leftGameSlugs: ['a'.repeat(201)] })],
    ['1,001 slugs', JSON.stringify({ leftGameSlugs: slugs(1001) })],
  ])('answers 400 to %s and refreshes nothing', async (_, body) => {
    const response = await call(`Bearer ${secret}`, body);

    expect(response.status).toBe(400);
    expect(revalidateTag).not.toHaveBeenCalled();
  });

  it('answers 401 to a valid body without the secret', async () => {
    const response = await call(undefined, JSON.stringify({ leftGameSlugs: ['master-chess'] }));

    expect(response.status).toBe(401);
    expect(revalidateTag).not.toHaveBeenCalled();
  });

  it.each([
    ['no token', undefined],
    ['a wrong token', `Bearer ${secret.slice(0, -1)}x`],
    ['the secret without Bearer', secret],
    ['an empty bearer', 'Bearer '],
  ])('answers 401 to %s and refreshes nothing', async (_, authorization) => {
    const response = await call(authorization);

    expect(response.status).toBe(401);
    expect(revalidateTag).not.toHaveBeenCalled();
  });

  it.each([
    ['unset', undefined],
    ['empty', ''],
  ])('answers 401 to everything when REVALIDATE_SECRET is %s', async (_, value) => {
    vi.stubEnv('REVALIDATE_SECRET', value);

    expect((await call('Bearer ')).status).toBe(401);
    expect((await call('Bearer undefined')).status).toBe(401);
    expect(revalidateTag).not.toHaveBeenCalled();
  });
});
