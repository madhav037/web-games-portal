import { expect, test } from '@playwright/test';
import { blockGameHosts } from '../block-game-hosts';
import { playOnThisDevice, signInFromHeader, uniqueEmail } from '../sign-in-steps';
import { apiBaseUrl } from '../site';
import { catalogLinks, saveWarmedPages, signedInDeviceFile } from './warmed-pages';

const pagesToWarm = [
  '/',
  '/game/master-chess',
  '/category/puzzle',
  '/tag/relaxing',
  '/games-like/tile-valley',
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

test("a signed-in device keeps a copy of the Account's Recently played", async ({
  page,
  request,
}) => {
  await blockGameHosts({ page });
  await page.goto('/');
  await signInFromHeader(page, request, uniqueEmail('outage'));
  await playOnThisDevice(page, 'master-chess');
  await page.goto('/');
  await expect(page.getByRole('region', { name: 'Keep playing' }).getByRole('link')).toHaveText([
    'Master Chess',
  ]);
  await page.context().storageState({ path: signedInDeviceFile });
});
