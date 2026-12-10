import { expect, type APIRequestContext, test } from '@playwright/test';
import { blockGameHosts } from './block-game-hosts';
import { apiBaseUrl } from './site';

test.beforeEach(blockGameHosts);

async function createChallenge(request: APIRequestContext, gameSlug: string): Promise<string> {
  const response = await request.post(`${apiBaseUrl}/v1/challenges`, {
    data: { gameSlug, messageKey: 'play-with-me' },
    headers: { 'x-forwarded-for': `198.51.100.${Math.floor(Math.random() * 250)}` },
  });
  expect(response.status()).toBe(201);
  return ((await response.json()) as { data: { code: string } }).data.code;
}

test('a Challenge link opens the Game page with the ribbon, counted once, under the Game as canonical', async ({
  page,
  request,
}) => {
  const code = await createChallenge(request, 'golf-orbit');
  const opened = page.waitForResponse(
    (response) =>
      response.url().endsWith(`/v1/challenges/${code}/opens`) && response.status() === 204,
  );

  await page.goto(`/c/${code.toUpperCase()}`);

  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Golf Orbit');
  const ribbon = page.getByRole('region', { name: 'Message from a friend' });
  await expect(ribbon).toContainText('A friend sent you this game');
  await expect(ribbon).toContainText('Play this with me');
  await opened;
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
    'href',
    /\/game\/golf-orbit$/,
  );
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
  await expect(page.locator('meta[property="og:title"]')).toHaveAttribute(
    'content',
    'Play Golf Orbit with me',
  );

  await ribbon.getByRole('button', { name: 'Close the message' }).click();
  await expect(ribbon).toBeHidden();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Golf Orbit');
});

test('an unknown Challenge link shows the Game not-found page with a 404 status', async ({
  page,
}) => {
  const response = await page.goto('/c/zzzz2345');

  expect(response?.status()).toBe(404);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('This game has left the arcade');
});

test.describe('on desktop', () => {
  test.skip(({ isMobile }) => isMobile, 'desktop layout only');

  test('Play this with me copies a Challenge link that opens this Game', async ({
    page,
    context,
  }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.goto('/game/golf-orbit');

    await page.getByRole('button', { name: 'Play this with me' }).click();

    await expect(page.getByRole('button', { name: 'Link copied!' })).toBeVisible();
    const link = await page.evaluate(() => navigator.clipboard.readText());
    expect(link).toMatch(/\/c\/[a-hjkmnp-z2-9]{8}$/);
    await page.goto(new URL(link).pathname);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Golf Orbit');
  });

  test('Play this with me copies the plain Game link when a Challenge link cannot be made', async ({
    page,
    context,
  }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.route('**/v1/challenges', (route) => route.fulfill({ status: 503 }));
    await page.goto('/game/golf-orbit');

    await page.getByRole('button', { name: 'Play this with me' }).click();

    await expect(page.getByRole('button', { name: 'Link copied!' })).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toMatch(
      /\/game\/golf-orbit$/,
    );
  });
});
