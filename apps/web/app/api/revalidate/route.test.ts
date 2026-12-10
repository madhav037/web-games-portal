import { revalidateTag } from 'next/cache';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { POST } from './route';

vi.mock('next/cache', () => ({ revalidateTag: vi.fn() }));

const secret = 'test-revalidate-secret-0123456789abcdef';

function call(authorization?: string): Response {
  return POST(
    new Request('http://web.test/api/revalidate', {
      method: 'POST',
      headers: authorization === undefined ? {} : { authorization },
    }),
  );
}

describe('POST /api/revalidate', () => {
  beforeEach(() => {
    vi.stubEnv('REVALIDATE_SECRET', secret);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.mocked(revalidateTag).mockClear();
  });

  it('marks the catalog data stale, keeping it, when the bearer secret is right', () => {
    const response = call(`Bearer ${secret}`);

    expect(response.status).toBe(200);
    expect(revalidateTag).toHaveBeenCalledExactlyOnceWith('catalog', 'max');
  });

  it.each([
    ['no token', undefined],
    ['a wrong token', `Bearer ${secret.slice(0, -1)}x`],
    ['the secret without Bearer', secret],
    ['an empty bearer', 'Bearer '],
  ])('answers 401 to %s and refreshes nothing', (_, authorization) => {
    const response = call(authorization);

    expect(response.status).toBe(401);
    expect(revalidateTag).not.toHaveBeenCalled();
  });

  it.each([
    ['unset', undefined],
    ['empty', ''],
  ])('answers 401 to everything when REVALIDATE_SECRET is %s', (_, value) => {
    vi.stubEnv('REVALIDATE_SECRET', value);

    expect(call('Bearer ').status).toBe(401);
    expect(call('Bearer undefined').status).toBe(401);
    expect(revalidateTag).not.toHaveBeenCalled();
  });
});
