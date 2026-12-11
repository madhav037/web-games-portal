import { NextRequest } from 'next/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { proxy } from './proxy';

const key = 'test-indexnow-key-0123';

function get(path: string): Response {
  return proxy(new NextRequest(new URL(path, 'http://web.test')));
}

describe('IndexNow key file', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('serves the key as plain text at /<key>.txt', async () => {
    vi.stubEnv('INDEXNOW_KEY', key);

    const response = get(`/${key}.txt`);

    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toBe('text/plain; charset=utf-8');
    expect(await response.text()).toBe(key);
  });

  it.each([
    ['another .txt name', `/${key}x.txt`],
    ['robots.txt', '/robots.txt'],
  ])('hands %s on to the normal routes', (_, path) => {
    vi.stubEnv('INDEXNOW_KEY', key);

    expect(get(path).headers.get('x-middleware-next')).toBe('1');
  });

  it.each([
    ['unset', undefined],
    ['empty', ''],
  ])('hands every path on when INDEXNOW_KEY is %s', (_, value) => {
    vi.stubEnv('INDEXNOW_KEY', value);

    expect(get('/undefined.txt').headers.get('x-middleware-next')).toBe('1');
    expect(get('/.txt').headers.get('x-middleware-next')).toBe('1');
  });
});

describe('the path for the not-found pages', () => {
  it.each(['/game/robot-battle', '/games-like/robot-battle'])(
    'passes %s on in the x-pathname request header',
    (path) => {
      expect(get(path).headers.get('x-middleware-request-x-pathname')).toBe(path);
    },
  );
});
