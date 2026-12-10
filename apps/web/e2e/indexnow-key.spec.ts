import { expect, test } from '@playwright/test';
import { indexNowKey } from './site';

test('serves the IndexNow key file at /<key>.txt and no other .txt name', async ({ request }) => {
  const keyFile = await request.get(`/${indexNowKey}.txt`);
  expect(keyFile.status()).toBe(200);
  expect(keyFile.headers()['content-type']).toBe('text/plain; charset=utf-8');
  expect(await keyFile.text()).toBe(indexNowKey);

  expect((await request.get(`/${indexNowKey}-other.txt`)).status()).toBe(404);
  const robots = await request.get('/robots.txt');
  expect(robots.status()).toBe(200);
  expect(await robots.text()).toContain('User-Agent');
});
