import { expect, test } from '@playwright/test';
import { blockGameHosts } from './block-game-hosts';
import { fakeSentryUrl } from './fake-sentry';

test.beforeEach(blockGameHosts);

test('with the browser DSN unset no request goes to any Sentry host', async ({ page }) => {
  const sentryRequests: string[] = [];
  page.on('request', (request) => {
    const url = request.url();
    if (/sentry/i.test(new URL(url).hostname) || url.startsWith(fakeSentryUrl)) {
      sentryRequests.push(url);
    }
  });

  for (const url of ['/', '/game/master-chess']) {
    await page.goto(url, { waitUntil: 'load' });
    await page.evaluate(() => {
      setTimeout(() => {
        throw new Error('Thrown by the e2e check with Sentry off');
      });
    });
    await page.waitForTimeout(1000);
  }

  expect(sentryRequests).toEqual([]);
  expect(await page.evaluate(() => '__SENTRY__' in globalThis)).toBe(false);
});

test('no source map is served, even from a build that ran the source-map upload', async ({
  page,
  request,
}) => {
  const scripts: string[] = [];
  page.on('response', (response) => {
    if (response.request().resourceType() === 'script') scripts.push(response.url());
  });

  await page.goto('/game/master-chess', { waitUntil: 'load' });

  expect(scripts).not.toEqual([]);
  for (const url of scripts) {
    expect((await request.get(`${url}.map`)).status(), url).toBe(404);
    expect(await (await request.get(url)).text(), url).not.toContain('sourceMappingURL');
  }
});
