import { expect, test } from '@playwright/test';
import { blockGameHosts } from './block-game-hosts';
import { sidewaysOverflow, widestSidewaysOverflowThroughAnimations } from './sideways-overflow';

test.beforeEach(blockGameHosts);

test('a player opens a Game from the home page and gets its sandboxed iframe', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('listitem').first()).toBeVisible();
  await page.getByRole('link', { name: 'Master Chess' }).click();

  await expect(page).toHaveURL('/game/master-chess');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Master Chess');
  const frame = page.getByTitle('Play Master Chess');
  await expect(frame).toHaveAttribute('src', 'https://playgama.com/export/game/master-chess');
  await expect(frame).toHaveAttribute(
    'sandbox',
    'allow-scripts allow-same-origin allow-popups allow-forms',
  );
  await expect(frame).toHaveAttribute('allow', 'fullscreen; autoplay; gamepad');
});

test('the Game page gives the game the screen: a back button and the title, no tab bar', async ({
  page,
}) => {
  await page.goto('/game/master-chess');

  await expect(page.getByRole('link', { name: 'Back to games' })).toBeVisible();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Master Chess');
  await expect(page.getByRole('navigation', { name: 'Main' })).toBeHidden();
  await expect(page.getByRole('banner')).toBeHidden();
});

test('the first paint waits for the loading stage, so no paint shows only the top bar', async ({
  page,
  request,
}) => {
  const html = await (await request.get('/game/master-chess')).text();
  const head = html.slice(0, html.indexOf('</head>'));
  expect(head).toContain('<link rel="expect" href="#game-stage" blocking="render"/>');

  await page.goto('/game/master-chess');
  await expect(page.locator('#game-stage').getByTitle('Play Master Chess')).toBeAttached();
});

test('the back button returns to the home page', async ({ page }) => {
  await page.goto('/game/master-chess');

  await page.getByRole('link', { name: 'Back to games' }).click();

  await expect(page).toHaveURL('/');
  await expect(page.getByRole('link', { name: 'Master Chess' }).first()).toBeVisible();
});

test('an unknown Game shows the not-found page with a 404 status', async ({ page }) => {
  const response = await page.goto('/game/no-such-game');

  expect(response?.status()).toBe(404);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    'No Such Game has left the arcade',
  );
});

test('an unknown Game offers the closest Game by the words of its address', async ({ page }) => {
  await page.goto('/game/master-chess-online');

  await page.getByRole('link', { name: 'Play it now' }).click();
  await expect(page).toHaveURL('/game/master-chess');
});

test('an unknown Game whose words match no single Game still offers the closest ones', async ({
  page,
}) => {
  await page.goto('/game/chess-puzzle-3d');

  const alsoClose = page.getByRole('region', { name: 'Also close' });
  await expect(alsoClose.getByRole('link', { name: /Nuts Puzzle/ })).toBeVisible();
  await page.getByRole('link', { name: 'Play it now' }).click();
  await expect(page).toHaveURL('/game/master-chess');
});

test('the not-found page keeps the way home', async ({ page }) => {
  await page.goto('/game/no-such-game');

  await page.getByRole('link', { name: 'Back to games' }).click();
  await expect(page).toHaveURL('/');
});

test.describe('at 360 px wide', () => {
  test.use({ viewport: { width: 360, height: 780 } });

  for (const path of ['/game/master-chess', '/game/no-such-game']) {
    test(`${path} has no sideways scroll`, async ({ page }) => {
      await page.goto(path);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

      expect(await sidewaysOverflow(page)).toBe(0);
    });
  }

  test('the Game stage stays inside the screen through every frame of its start bounce', async ({
    page,
  }) => {
    await page.goto('/game/master-chess');
    await expect(page.getByText('Loading Master Chess')).toBeHidden();

    expect(await widestSidewaysOverflowThroughAnimations(page)).toBe(0);
  });
});
