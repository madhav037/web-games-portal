import { expect, test } from '@playwright/test';
import { apiBaseUrl } from '../site';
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
  const challenge = await request.post(`${apiBaseUrl}/v1/challenges`, {
    data: { gameSlug: 'master-chess', messageKey: 'play-with-me' },
  });
  expect(challenge.status()).toBe(201);
  const { code } = ((await challenge.json()) as { data: { code: string } }).data;
  const warmed: Record<string, string[]> = {};
  for (const url of [...pagesToWarm, `/c/${code}`]) {
    const response = await request.get(url);
    expect(response.status(), url).toBe(200);
    const html = await response.text();
    if (url === '/')
      expect(html, 'the home page shows both rankings').toMatch(/id="trending"[\s\S]*id="popular"/);
    warmed[url] = catalogLinks(html);
    expect(
      warmed[url].filter((href) => href.startsWith('/game/')).length,
      `${url} links Games`,
    ).toBeGreaterThan(0);
  }
  expect((await request.get('/search?q=outage')).status()).toBe(200);
  await saveWarmedPages(warmed);
});
