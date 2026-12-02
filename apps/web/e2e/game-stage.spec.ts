import { expect, type Page, test } from '@playwright/test';
import { blockGameHosts } from './block-game-hosts';

const gameHosts = /^https:\/\/([a-z0-9-]+\.)?playgama\.com\//;

function holdGameHosts(page: Page, ms: number) {
  return page.route(gameHosts, async (route) => {
    await new Promise((resolve) => setTimeout(resolve, ms));
    await route.abort();
  });
}

test.beforeEach(blockGameHosts);

test('the tab title names the Game', async ({ page }) => {
  await page.goto('/game/master-chess');

  await expect(page).toHaveTitle('Master Chess: play free on Playnest');
});

test('the loading moment shows the Category sound word, then clears once the frame loads', async ({
  page,
}) => {
  await holdGameHosts(page, 3000);
  await page.goto('/game/master-chess', { waitUntil: 'domcontentloaded' });

  await expect(page.getByText('Loading Master Chess')).toBeVisible();
  await expect(page.getByText('VS!')).toBeVisible();
  await expect(page.getByText('Loading Master Chess')).toBeHidden({ timeout: 10_000 });
});

test('after 10 seconds of loading it offers three other Games', async ({ page }) => {
  await page.clock.install();
  await page.route(gameHosts, () => undefined);
  await page.goto('/game/master-chess');
  await expect(page.getByText('Loading Master Chess')).toBeVisible();

  await page.clock.fastForward(10_000);

  await expect(page.getByText('Taking a while? Try one of these')).toBeVisible();
  const picks = page
    .locator('ul', { has: page.getByRole('link') })
    .first()
    .getByRole('link');
  await expect(picks).toHaveCount(3);
});

test('Play next lists similar Games that open their own Game page', async ({ page }) => {
  await page.goto('/game/master-chess');
  const playNext = page.getByRole('region', { name: 'Play next' });

  await expect(playNext.getByRole('link')).toHaveCount(6);
  const first = playNext.getByRole('link').first();
  const href = await first.getAttribute('href');
  expect(href).toMatch(/^\/game\/(?!master-chess$)/);
  await first.click();
  await expect(page).toHaveURL(href ?? '');
});

test('About lists how to play and the Feed’s description below the games', async ({ page }) => {
  await page.goto('/game/golf-orbit');

  const about = page.getByRole('region', { name: 'About Golf Orbit' });
  await expect(about).toContainText('shot');
  await expect(about).toContainText('golf');
  await expect(about.getByText('How to play', { exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Sports', exact: true })).toHaveAttribute(
    'href',
    '/category/sports',
  );
});

test.describe('on desktop', () => {
  test.skip(({ isMobile }) => isMobile, 'desktop layout only');

  test('Play this with me copies the link to the Game', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.goto('/game/golf-orbit');

    await page.getByRole('button', { name: 'Play this with me' }).click();

    await expect(page.getByRole('button', { name: 'Link copied!' })).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toMatch(
      /\/game\/golf-orbit$/,
    );
  });

  test('Fullscreen fills the screen and always offers a way out', async ({ page }) => {
    await page.goto('/game/golf-orbit');

    await page.getByRole('button', { name: 'Fullscreen', exact: true }).click();
    const exit = page.getByRole('button', { name: 'Exit fullscreen' });
    await expect(exit).toBeVisible();
    await exit.click();

    await expect(exit).toBeHidden();
  });
});

test.describe('the What next sheet', () => {
  test.skip(({ isMobile }) => isMobile, 'desktop layout only');

  async function playThenLeaveFullscreen(page: Page) {
    await page.getByRole('button', { name: 'Fullscreen', exact: true }).click();
    await page.getByRole('button', { name: 'Exit fullscreen' }).click();
    await expect(page.getByRole('button', { name: 'Exit fullscreen' })).toBeHidden();
  }

  test('shows once after a minute of play, never sooner, with equal ways back', async ({
    page,
  }) => {
    await page.clock.install();
    await page.goto('/game/golf-orbit');
    await expect(page.getByText('Loading Golf Orbit')).toBeHidden();
    const sheet = page.getByRole('dialog', { name: 'Nice one! Up next' });

    await playThenLeaveFullscreen(page);
    await expect(sheet).toBeHidden();

    await page.clock.fastForward(61_000);
    await playThenLeaveFullscreen(page);
    await expect(sheet).toBeVisible();
    await expect(sheet.getByRole('link')).toHaveCount(4);
    await sheet.getByRole('button', { name: 'Back to the game' }).click();
    await expect(sheet).toBeHidden();

    await playThenLeaveFullscreen(page);
    await expect(sheet).toBeHidden();
  });
});

test.describe('on a phone held upright', () => {
  test.skip(({ isMobile }) => !isMobile, 'phone layout only');

  test('a landscape Game asks to turn the phone sideways and offers fullscreen', async ({
    page,
  }) => {
    await holdGameHosts(page, 3000);
    await page.goto('/game/golf-orbit', { waitUntil: 'domcontentloaded' });

    await expect(page.getByText('Turn your phone sideways')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Play fullscreen' }).first()).toBeVisible();
  });

  test('a portrait Game gets a tall frame', async ({ page }) => {
    await page.goto('/game/sudoku-online');
    const frame = await page.getByTitle('Play Sudoku Online').boundingBox();

    expect(frame?.height ?? 0).toBeGreaterThan(frame?.width ?? Infinity);
  });
});
