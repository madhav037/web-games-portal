import { expect, type Page, test } from '@playwright/test';
import { blockGameHosts } from './block-game-hosts';
import { holdFirstAnswer, holdFirstRequest } from './held-answer';
import {
  signInByEmailLink,
  signInFromHeader,
  uniqueEmail,
  useFreshClientIp,
} from './sign-in-steps';

test.beforeEach(async ({ page }, testInfo) => {
  await blockGameHosts({ page });
  await useFreshClientIp(page, testInfo, '198.51.100');
});

const heart = (page: Page) => page.getByRole('button', { name: /Favorites$/ });

const favorites = (page: Page) =>
  page.getByRole('region', { name: 'Favorites' }).getByRole('listitem');

test('a Guest heart opens sign-in, and the Game is a Favorite once signed in', async ({
  page,
  request,
}) => {
  await page.goto('/game/golf-orbit');
  await heart(page).click();

  const sheet = page.getByRole('dialog');
  await expect(sheet.getByRole('heading', { name: 'What year were you born?' })).toBeVisible();
  await sheet.getByLabel('Year', { exact: true }).selectOption('1990');
  await sheet.getByRole('button', { name: 'Next' }).click();
  await expect(sheet.getByRole('heading', { name: 'Save it to your Favorites' })).toBeVisible();
  await signInByEmailLink(page, request, sheet, uniqueEmail('heart'));

  await page.goto('/library?tab=favorites');
  await expect(favorites(page)).toHaveText(['Golf Orbit']);
  await expect(page.getByRole('region', { name: 'Keep your games on every device' })).toBeHidden();
});

test('signed in, the heart saves a Game to the Library and removes it again', async ({
  page,
  request,
}) => {
  await page.goto('/');
  await signInFromHeader(page, request, uniqueEmail('saver'));

  await page.goto('/library?tab=favorites');
  await expect(page.getByText('No Favorites yet')).toBeVisible();

  await page.goto('/game/master-chess');
  await expect(heart(page)).toHaveAttribute('aria-pressed', 'false');
  await heart(page).click();
  await expect(heart(page)).toHaveAccessibleName('Remove from Favorites');
  await expect(heart(page)).toHaveAttribute('aria-pressed', 'true');

  await page.reload();
  await expect(heart(page)).toHaveAttribute('aria-pressed', 'true');
  await page.goto('/library?tab=favorites');
  await expect(favorites(page)).toHaveText(['Master Chess']);

  await page.goto('/game/master-chess');
  await expect(heart(page)).toHaveAttribute('aria-pressed', 'true');
  await heart(page).click();
  await expect(heart(page)).toHaveAttribute('aria-pressed', 'false');
  await page.goto('/library?tab=favorites');
  await expect(page.getByText('No Favorites yet')).toBeVisible();
});

test('signed in, a heart press made before the saved Favorites arrive is kept', async ({
  page,
  request,
}) => {
  await page.goto('/');
  await signInFromHeader(page, request, uniqueEmail('early-saver'));
  const library = await holdFirstAnswer(page, '**/v1/library');

  await page.goto('/game/master-chess');
  await library.asked;
  await heart(page).click();
  await expect(heart(page)).toHaveAttribute('aria-pressed', 'true');
  await library.answer();

  await expect(heart(page)).toHaveAttribute('aria-pressed', 'true');
  await page.reload();
  await expect(heart(page)).toHaveAttribute('aria-pressed', 'true');
});

test('Favorites that fail to load offer Try again, which loads them', async ({ page, request }) => {
  await page.goto('/');
  await signInFromHeader(page, request, uniqueEmail('retry-favorites'));
  await page.goto('/game/golf-orbit');
  await heart(page).click();
  await expect(heart(page)).toHaveAttribute('aria-pressed', 'true');
  await page.route('**/v1/library', (route) => route.abort());

  await page.goto('/library?tab=favorites');
  const section = page.getByRole('region', { name: 'Favorites' });
  await expect(section.getByRole('status')).toContainText("Couldn't load your Favorites");
  await page.unroute('**/v1/library');
  await section.getByRole('button', { name: 'Try again' }).click();

  await expect(favorites(page)).toHaveText(['Golf Orbit']);
  await expect(section.getByRole('button', { name: 'Try again' })).toHaveCount(0);
});

test('a failed save leaves the heart as it was and says so', async ({ page, request }) => {
  await page.goto('/');
  await signInFromHeader(page, request, uniqueEmail('offline'));

  await page.goto('/game/golf-orbit');
  await expect(heart(page)).toHaveAttribute('aria-pressed', 'false');
  await page.route('**/v1/library/favorites/**', (route) => route.abort());
  await heart(page).click();

  await expect(
    page.getByRole('status').filter({ hasText: "Couldn't save right now, try again" }),
  ).toBeAttached();
  await expect(heart(page)).toHaveAttribute('aria-pressed', 'false');
});

test('on a slow network, a quick save then remove leaves the Game out of Favorites', async ({
  page,
  request,
}) => {
  await page.goto('/');
  await signInFromHeader(page, request, uniqueEmail('quick-saver'));
  const releaseSave = await holdFirstRequest(page, '**/v1/library/favorites/backgammon');

  await page.goto('/game/backgammon');
  await expect(heart(page)).toHaveAccessibleName('Add to Favorites');
  await heart(page).click();
  const removed = page.waitForResponse(
    (response) =>
      response.url().endsWith('/v1/library/favorites/backgammon') &&
      response.request().method() === 'DELETE',
  );
  await heart(page).click();
  await expect(heart(page)).toHaveAccessibleName('Add to Favorites');
  releaseSave();
  await removed;
  await page.waitForLoadState('networkidle');

  await page.goto('/library?tab=favorites');
  await expect(page.getByText('No Favorites yet')).toBeVisible();
});

test('on a slow network, a save that fails after a quick remove and save again leaves the heart on', async ({
  page,
  request,
}) => {
  await page.goto('/');
  await signInFromHeader(page, request, uniqueEmail('lost-save'));
  let releaseSave = () => {};
  const saveReleased = new Promise<void>((resolve) => (releaseSave = resolve));
  await page.route(
    '**/v1/library/favorites/backgammon',
    async (route) => {
      await saveReleased;
      await route.abort('connectionreset');
    },
    { times: 1 },
  );

  await page.goto('/game/backgammon');
  await expect(heart(page)).toHaveAccessibleName('Add to Favorites');
  await heart(page).click();
  await heart(page).click();
  const savedAgain = page.waitForResponse(
    (response) =>
      response.url().endsWith('/v1/library/favorites/backgammon') &&
      response.request().method() === 'PUT' &&
      response.ok(),
  );
  await heart(page).click();
  releaseSave();
  await savedAgain;

  await expect(heart(page)).toHaveAccessibleName('Remove from Favorites');
  await page.goto('/library?tab=favorites');
  await expect(favorites(page)).toHaveCount(1);
});
