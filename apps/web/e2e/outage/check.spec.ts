import { expect, test } from '@playwright/test';
import { blockGameHosts } from '../block-game-hosts';
import { expectNoPersonalData, playerSecrets, reportedEvents } from '../fake-sentry';
import { catalogLinks, loadWarmedPages, signedInDeviceFile } from './warmed-pages';

test('pages viewed before the outage keep answering with their full content after a refresh call', async ({
  request,
}) => {
  const secret = process.env.REVALIDATE_SECRET;
  expect(secret, 'REVALIDATE_SECRET must be set as on the web server').toBeTruthy();
  expect((await request.post('/api/revalidate')).status()).toBe(401);
  const refresh = await request.post('/api/revalidate', {
    headers: { authorization: `Bearer ${secret}` },
  });
  expect(refresh.status()).toBe(200);

  for (const [url, links] of Object.entries(await loadWarmedPages())) {
    for (const view of ['first', 'second']) {
      const response = await request.get(url);
      expect(response.status(), `${url}, ${view} view`).toBe(200);
      expect(catalogLinks(await response.text()), `${url}, ${view} view`).toEqual(links);
    }
  }
});

for (const url of ['/game/never-viewed-before-the-outage', '/search?q=outage']) {
  test(`${url} shows the error page`, async ({ page }) => {
    const response = await page.goto(url);

    expect(response?.status()).toBe(500);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Hit a snag');
  });
}

test('Surprise me sends the player to Browse', async ({ request }) => {
  const response = await request.get('/surprise', { maxRedirects: 0 });

  expect(response.status()).toBe(307);
  expect(response.headers()['location']).toBe('/browse');
  expect(response.headers()['cache-control']).toBe('no-store');
});

test('the privacy policy still shows its title and text', async ({ page }) => {
  const response = await page.goto('/privacy');

  expect(response?.status()).toBe(200);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Privacy policy');
  await expect(page.getByRole('heading', { name: 'What an Account holds' })).toBeVisible();
});

test.describe('a signed-in device while the API is down', () => {
  test.use({ storageState: signedInDeviceFile });

  test('Keep playing shows the device copy and the heart says the tap did not count', async ({
    page,
  }) => {
    await blockGameHosts({ page });
    await page.goto('/');
    const row = page.getByRole('region', { name: 'Keep playing' });
    await expect(row.getByRole('link')).toHaveText(['Master Chess']);

    await page.goto('/game/master-chess');
    await page.getByRole('button', { name: 'Add to Favorites' }).click();
    await expect(
      page.getByRole('status').filter({ hasText: "Couldn't save right now, try again" }),
    ).toBeAttached();

    await page.goto('/');
    await expect(row.getByRole('link')).toHaveText(['Master Chess']);
  });
});

test('a server-rendering error reaches Sentry from the server with its route and no personal data', async ({
  page,
  context,
  baseURL,
}) => {
  await context.addCookies([{ name: 'session', value: playerSecrets.cookie, url: baseURL }]);
  await page.setExtraHTTPHeaders({
    authorization: `Bearer ${playerSecrets.token}`,
    'x-forwarded-for': '203.0.113.7',
  });

  const response = await page.goto(
    `/search?q=${encodeURIComponent(playerSecrets.email)}&token=${playerSecrets.token}`,
  );

  expect(response?.status()).toBe(500);
  const { events, envelopes } = await reportedEvents(
    (event) => event.tags?.app === 'web' && event.tags.route === '/search',
  );
  expect(events[0]?.release).toBe(process.env.SENTRY_RELEASE);
  expectNoPersonalData(envelopes);
  expect(JSON.stringify(envelopes)).not.toContain('203.0.113.7');
});
