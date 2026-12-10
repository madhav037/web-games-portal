import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { blockGameHosts } from './block-game-hosts';
import { expectNoPersonalData, playerSecrets, reportedEvents } from './fake-sentry';

test.beforeEach(blockGameHosts);

test('an error in the page reaches Sentry once, with the release and no personal data, and the page keeps working', async ({
  page,
  context,
  baseURL,
}) => {
  await context.addCookies([{ name: 'session', value: playerSecrets.cookie, url: baseURL }]);
  await page.goto(
    `/game/master-chess?token=${playerSecrets.token}&email=${encodeURIComponent(playerSecrets.email)}`,
  );
  await page.waitForFunction(() => '__SENTRY__' in globalThis);
  const run = randomUUID();
  const message = `Thrown by e2e run ${run} for ${playerSecrets.email}`;

  await page.evaluate((thrown) => {
    setTimeout(() => {
      throw new Error(thrown);
    });
  }, message);

  const { events, envelopes } = await reportedEvents(
    (event) => event.exception?.values?.some((value) => value.value?.includes(run)) ?? false,
  );
  expect(events).toHaveLength(1);
  expect(events[0]?.release).toBe(process.env.SENTRY_RELEASE);
  expect(events[0]?.exception?.values?.[0]?.value).toContain('[email]');
  expectNoPersonalData(envelopes);

  await page.getByRole('link', { name: 'Back to games' }).click();
  await expect(page).toHaveURL('/');
});

test('the Sentry SDK is downloaded only after the page has loaded', async ({ page }) => {
  const scripts = new Map<string, Promise<string>>();
  page.on('response', (response) => {
    if (response.request().resourceType() === 'script')
      scripts.set(response.url(), response.text());
  });

  await page.goto('/game/master-chess');
  await page.waitForFunction(() => '__SENTRY__' in globalThis);

  const sdkUrls: string[] = [];
  for (const [url, text] of scripts)
    if ((await text).includes('sentry.javascript')) sdkUrls.push(url);
  expect(sdkUrls).not.toEqual([]);
  const startedAfterLoad = await page.evaluate((urls) => {
    const [navigation] = performance.getEntriesByType(
      'navigation',
    ) as PerformanceNavigationTiming[];
    return urls.map(
      (url) =>
        (performance.getEntriesByName(url)[0]?.startTime ?? 0) >=
        (navigation?.loadEventStart ?? Infinity),
    );
  }, sdkUrls);
  expect(startedAfterLoad.every(Boolean)).toBe(true);
});

test('Sentry writes no cookie and no storage entry in the browser', async ({ page, context }) => {
  await page.goto('/game/master-chess');
  await page.waitForFunction(() => '__SENTRY__' in globalThis);
  const message = `Thrown by e2e storage check ${randomUUID()}`;
  await page.evaluate((thrown) => {
    setTimeout(() => {
      throw new Error(thrown);
    });
  }, message);
  await reportedEvents((event) => event.exception?.values?.[0]?.value === message);

  expect(await context.cookies()).toEqual([]);
  const storageKeys = await page.evaluate(() => [
    ...Object.keys(localStorage),
    ...Object.keys(sessionStorage),
  ]);
  expect(storageKeys.filter((key) => /sentry/i.test(key))).toEqual([]);
});

const randomGameLink =
  /\/game\/[a-z0-9-]+(?=\\",\\"children\\":\[\[\\"\$\\",\\"\$L\d+\\",null,\{\\"ref\\":\\"\$undefined\\",\\"icon\\":\{\\"name\\":\\"shuffle)/g;

test('public HTML carries nothing from Sentry and is identical across two visits apart from the random Game link', async ({
  request,
}) => {
  for (const url of ['/', '/category/puzzle', '/game/master-chess']) {
    const html = await (await request.get(url)).text();
    expect(html, url).not.toMatch(/sentry|baggage/i);
  }
  for (const url of ['/', '/category/puzzle']) {
    await expect(async () => {
      const [first, second] = await Promise.all(
        [1, 2].map(async () => (await (await request.get(url)).text()).replace(randomGameLink, '')),
      );
      expect(second, url).toBe(first);
    }).toPass({ intervals: [500], timeout: 10_000 });
  }
});
