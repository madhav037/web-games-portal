import { expect, test } from '@playwright/test';
import { expectNoPersonalData, playerSecrets, reportedEvents } from '../fake-sentry';
import { catalogLinks, loadWarmedPages } from './warmed-pages';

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
