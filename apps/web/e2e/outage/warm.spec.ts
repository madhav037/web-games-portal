import { expect, test } from '@playwright/test';
import { catalogLinks, firstLink, saveWarmedPages } from './warmed-pages';

test('viewing pages with the API up stores their data for an outage', async ({ request }) => {
  const home = await (await request.get('/')).text();
  const urls = [
    '/',
    firstLink(home, 'game'),
    firstLink(home, 'category'),
    firstLink(home, 'tag'),
    '/browse',
    '/browse?page=2',
  ];
  const warmed: Record<string, string[]> = {};
  for (const url of urls) {
    const response = await request.get(url);
    expect(response.status(), url).toBe(200);
    warmed[url] = catalogLinks(await response.text());
    expect(warmed[url].length, `${url} lists Games`).toBeGreaterThan(0);
  }
  expect((await request.get('/search?q=outage')).status()).toBe(200);
  await saveWarmedPages(warmed);
});
