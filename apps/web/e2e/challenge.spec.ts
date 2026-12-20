import AxeBuilder from '@axe-core/playwright';
import { expect, type APIRequestContext, type Page, test } from '@playwright/test';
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

const friendCard = (page: Page) => page.getByRole('region', { name: 'Message from a friend' });

test('the card sits on the Game until the Player presses into it, and stays gone', async ({
  page,
  request,
}) => {
  const code = await createChallenge(request, 'golf-orbit');
  await page.goto(`/c/${code}`);
  await expect(page.getByText('Loading Golf Orbit')).toBeHidden();
  const stage = page
    .locator('div', { has: page.locator('iframe[title="Play Golf Orbit"]') })
    .last();
  await expect(stage.getByRole('region', { name: 'Message from a friend' })).toBeVisible();

  await page.locator('iframe[title="Play Golf Orbit"]').click();

  await expect(friendCard(page)).toBeHidden();
  await page.getByRole('heading', { level: 1 }).click();
  await expect(friendCard(page)).toBeHidden();
});

test('the card shares no layout space: the Game sits where it does without a Challenge', async ({
  page,
  request,
}) => {
  const code = await createChallenge(request, 'golf-orbit');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const frameTop = async (path: string) => {
    await page.goto(path);
    return (await page.locator('iframe[title="Play Golf Orbit"]').boundingBox())?.y;
  };

  expect(await frameTop(`/c/${code}`)).toBe(await frameTop('/game/golf-orbit'));
});

test('axe finds nothing on a Challenge page that the Game page does not already have', async ({
  page,
  request,
}) => {
  const code = await createChallenge(request, 'golf-orbit');
  const violationsOf = async (path: string) => {
    await page.goto(path);
    await expect(page.getByText('Loading Golf Orbit')).toBeHidden();
    return (await new AxeBuilder({ page }).analyze()).violations.map(({ id }) => id);
  };

  const game = await violationsOf('/game/golf-orbit');
  await expect(friendCard(page)).toHaveCount(0);
  const challenge = await violationsOf(`/c/${code}`);
  await expect(friendCard(page)).toBeVisible();
  expect(challenge).toEqual(game);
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

  test('Fullscreen takes the card away for good', async ({ page, request }) => {
    await page.goto(`/c/${await createChallenge(request, 'golf-orbit')}`);
    await expect(friendCard(page)).toBeVisible();

    await page.getByRole('button', { name: 'Fullscreen', exact: true }).click();
    await expect(friendCard(page)).toBeHidden();
    await page.getByRole('button', { name: 'Exit fullscreen' }).click();
    await expect(page.getByRole('button', { name: 'Exit fullscreen' })).toBeHidden();

    await expect(friendCard(page)).toBeHidden();
  });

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

const presetLines = [
  'Play this with me',
  'You have to try this one',
  'Your turn next!',
  'Think you can beat me?',
];

async function ribbonOf(page: Page, link: string) {
  await page.goto(new URL(link).pathname);
  return page.getByRole('region', { name: 'Message from a friend' });
}

test.describe('sharing on desktop', () => {
  test.skip(({ isMobile }) => isMobile, 'desktop layout only');
  test.beforeEach(({ context }) => context.grantPermissions(['clipboard-read', 'clipboard-write']));

  test('the picker offers every preset line with the default picked, and the picked line goes with the link', async ({
    page,
  }) => {
    await page.goto('/game/golf-orbit');

    await page.getByRole('button', { name: 'Change the message' }).click();
    const picker = page.getByRole('dialog', { name: 'Pick your message' });
    await expect(picker.getByRole('button')).toHaveText(presetLines);
    await expect(picker.getByRole('button', { pressed: true })).toHaveText('Play this with me');
    await picker.evaluate((opened) =>
      Promise.all(opened.getAnimations().map((animation) => animation.finished)),
    );

    await picker.getByRole('button', { name: 'Your turn next!' }).click();
    await expect(picker).toBeHidden();
    await page.getByRole('button', { name: 'Your turn next!' }).click();

    await expect(page.getByRole('button', { name: 'Link copied!' })).toBeVisible();
    const ribbon = await ribbonOf(page, await page.evaluate(() => navigator.clipboard.readText()));
    await expect(ribbon).toContainText('“Your turn next!”');
  });

  test('the picker works from the keyboard and returns focus to its button', async ({ page }) => {
    await page.goto('/game/golf-orbit');
    const change = page.getByRole('button', { name: 'Change the message' });
    const picker = page.getByRole('dialog', { name: 'Pick your message' });

    await change.focus();
    await page.keyboard.press('Enter');
    await expect(picker).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(picker).toBeHidden();
    await expect(change).toBeFocused();

    await page.keyboard.press('Enter');
    await page.keyboard.press('Tab');
    await page.keyboard.press('Tab');
    await expect(picker.getByRole('button', { name: 'You have to try this one' })).toBeFocused();
    await page.keyboard.press('Enter');

    await expect(picker).toBeHidden();
    await expect(change).toBeFocused();
    await expect(page.getByRole('button', { name: 'You have to try this one' })).toBeVisible();
  });

  test('the share icon shares a Challenge link with the default line and no picker', async ({
    page,
  }) => {
    await page.goto('/game/golf-orbit');

    await page.getByRole('button', { name: 'Share this game' }).click();

    await expect(page.getByRole('dialog', { name: 'Pick your message' })).toBeHidden();
    await expect(
      page.getByRole('status').filter({ hasText: 'Link copied' }).first(),
    ).toBeAttached();
    const link = await page.evaluate(() => navigator.clipboard.readText());
    expect(link).toMatch(/\/c\/[a-hjkmnp-z2-9]{8}$/);
    await expect(await ribbonOf(page, link)).toContainText('“Play this with me”');
  });
});

test.describe('sharing on a phone', () => {
  test.skip(({ isMobile }) => !isMobile, 'phone share sheet only');
  test.beforeEach(({ page }) =>
    page.addInitScript(() => {
      const shared: ShareData[] = [];
      Object.assign(window, { shared });
      Object.assign(navigator, {
        canShare: () => true,
        share: (data: ShareData) => {
          shared.push(data);
          return Promise.resolve();
        },
      });
    }),
  );

  const sharedData = (page: Page) =>
    page.evaluate(() => (window as unknown as { shared: ShareData[] }).shared);

  test('the picked line is the share text and shows on the ribbon', async ({ page }) => {
    await page.goto('/game/golf-orbit');

    await page.getByRole('button', { name: 'Change the message' }).click();
    await page
      .getByRole('dialog', { name: 'Pick your message' })
      .getByRole('button', { name: 'Think you can beat me?' })
      .click();
    await page.getByRole('button', { name: 'Think you can beat me?' }).click();

    await expect.poll(() => sharedData(page)).toHaveLength(1);
    const [data] = await sharedData(page);
    expect(data?.text).toBe('Think you can beat me?');
    await expect(await ribbonOf(page, data?.url ?? '')).toContainText('“Think you can beat me?”');
  });

  test('the share icon shares the default line without a picker', async ({ page }) => {
    await page.goto('/game/golf-orbit');

    await page.getByRole('button', { name: 'Share this game' }).click();

    await expect.poll(() => sharedData(page)).toHaveLength(1);
    const [data] = await sharedData(page);
    expect(data?.text).toBe('Play this with me');
    expect(data?.url).toMatch(/\/c\/[a-hjkmnp-z2-9]{8}$/);
    await expect(page.getByRole('dialog', { name: 'Pick your message' })).toBeHidden();
  });
});
