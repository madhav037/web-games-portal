import { expect, test } from '@playwright/test';
import { catalogLinks, saveWarmedPages } from './warmed-pages';

const pagesToWarm = [
  '/',
  '/game/master-chess',
  '/category/puzzle',
  '/tag/relaxing',
  '/browse',
  '/browse?page=2',
];

test('viewing pages with the API up stores their data for an outage', async ({ request }) => {
  const warmed: Record<string, string[]> = {};
  for (const url of pagesToWarm) {
    const response = await request.get(url);
    expect(response.status(), url).toBe(200);
    warmed[url] = catalogLinks(await response.text());
    expect(
      warmed[url].filter((href) => href.startsWith('/game/')).length,
      `${url} links Games`,
    ).toBeGreaterThan(0);
  }
  expect((await request.get('/search?q=outage')).status()).toBe(200);
  await saveWarmedPages(warmed);
});
