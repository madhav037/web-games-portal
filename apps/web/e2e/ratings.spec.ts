import AxeBuilder from '@axe-core/playwright';
import { type APIRequestContext, expect, type Page, test } from '@playwright/test';
import { blockGameHosts } from './block-game-hosts';
import { holdFirstAnswer, holdFirstRequest } from './held-answer';
import {
  openSignIn,
  signInByEmailLink,
  signInFromHeader,
  signInWithSheet,
  uniqueEmail,
  useFreshClientIp,
} from './sign-in-steps';
import { comparable, signedInCookie } from './same-html';

test.beforeEach(async ({ page }, testInfo) => {
  await blockGameHosts({ page });
  await useFreshClientIp(page, testInfo, '100.64.78');
});

const ratingButton = (page: Page, name: 'Like' | 'Dislike') =>
  page.getByRole('group', { name: 'Rate this game' }).getByRole('button', { name, exact: true });

const randomIp = () => `10.${[0, 0, 0].map(() => Math.floor(Math.random() * 250) + 1).join('.')}`;

async function rateAsNewAccount(
  request: APIRequestContext,
  site: string,
  slug: string,
  value: 1 | -1,
): Promise<string> {
  const ip = randomIp();
  const cookie = await signedInCookie(request, site, uniqueEmail('html'), ip);
  const rated = await request.put(`/v1/ratings/${slug}`, {
    headers: { cookie, origin: site, 'x-forwarded-for': ip },
    data: { value },
  });
  expect(rated.status()).toBe(204);
  return cookie;
}

test('signed in, Like stays pressed after a reload, and can change and be taken back', async ({
  page,
  request,
}) => {
  await page.goto('/');
  await signInFromHeader(page, request, uniqueEmail('rater'));

  await page.goto('/game/word-finder');
  await expect(ratingButton(page, 'Like')).toHaveAttribute('aria-pressed', 'false');
  await ratingButton(page, 'Like').click();
  await expect(ratingButton(page, 'Like')).toHaveAttribute('aria-pressed', 'true');

  await page.reload();
  await expect(ratingButton(page, 'Like')).toHaveAttribute('aria-pressed', 'true');
  await expect(ratingButton(page, 'Dislike')).toHaveAttribute('aria-pressed', 'false');

  await ratingButton(page, 'Dislike').click();
  await expect(ratingButton(page, 'Dislike')).toHaveAttribute('aria-pressed', 'true');
  await expect(ratingButton(page, 'Like')).toHaveAttribute('aria-pressed', 'false');
  await ratingButton(page, 'Dislike').click();
  await expect(ratingButton(page, 'Dislike')).toHaveAttribute('aria-pressed', 'false');

  await page.reload();
  await expect(ratingButton(page, 'Like')).toHaveAttribute('aria-pressed', 'false');
  await expect(ratingButton(page, 'Dislike')).toHaveAttribute('aria-pressed', 'false');
});

test('a failed Rating leaves the buttons as they were and says so', async ({ page, request }) => {
  await page.goto('/');
  await signInFromHeader(page, request, uniqueEmail('rating-offline'));

  await page.goto('/game/word-finder');
  await expect(ratingButton(page, 'Like')).toHaveAttribute('aria-pressed', 'false');
  await page.route('**/v1/ratings/**', (route) => route.abort());
  await ratingButton(page, 'Like').click();

  await expect(
    page.getByRole('status').filter({ hasText: "Couldn't save right now, try again" }),
  ).toBeAttached();
  await expect(ratingButton(page, 'Like')).toHaveAttribute('aria-pressed', 'false');
});

test('a Game with 20 Ratings shows "N% liked", and its HTML is the same signed in and out', async ({
  page,
  playwright,
  baseURL,
}, testInfo) => {
  test.setTimeout(120_000);
  const site = baseURL ?? 'http://localhost:3000';
  const slug = testInfo.project.name === 'phone' ? 'mahjong-lines' : 'tile-valley';
  const raters = await playwright.request.newContext({ baseURL: site });
  const values = [...Array<1>(15).fill(1), ...Array<-1>(5).fill(-1)];
  const cookies: string[] = [];
  for (const value of values) cookies.push(await rateAsNewAccount(raters, site, slug, value));

  await expect(async () => {
    await page.goto(`/game/${slug}`);
    await expect(page.getByText('75% liked', { exact: true })).toBeVisible({ timeout: 1_000 });
  }).toPass({ timeout: 30_000 });
  await expect(page.getByRole('heading', { level: 1 }).locator('..')).toContainText('75% liked');

  const signedOut = await playwright.request.newContext({ baseURL: site });
  const path = `/game/${slug}`;
  const without = await (await signedOut.get(path)).text();
  const withCookie = await (
    await raters.get(path, { headers: { cookie: cookies[0] ?? '' } })
  ).text();
  expect(without).toContain('75% liked');
  expect(comparable(withCookie)).toEqual(comparable(without));
  await raters.dispose();
  await signedOut.dispose();
});

const guestLine = (page: Page) =>
  page.getByRole('status').filter({ hasText: 'so your vote counts' });

const storedGuestRatings = (page: Page) =>
  page.evaluate(() => localStorage.getItem('guest-ratings'));

test("a Guest's Like waits on the device, shows the line once, and counts after sign-in", async ({
  page,
  request,
}) => {
  await page.goto('/game/word-finder');
  await expect(guestLine(page)).toHaveCount(0);
  await ratingButton(page, 'Like').click();
  await expect(ratingButton(page, 'Like')).toHaveAttribute('aria-pressed', 'true');
  await expect(guestLine(page)).toBeVisible();
  await guestLine(page).getByRole('button', { name: 'Close' }).click();
  await expect(guestLine(page)).toHaveCount(0);
  await expect(ratingButton(page, 'Like')).toHaveAttribute('aria-pressed', 'true');

  await page.reload();
  await expect(ratingButton(page, 'Like')).toHaveAttribute('aria-pressed', 'true');
  await expect(guestLine(page)).toHaveCount(0);
  await ratingButton(page, 'Dislike').click();
  await ratingButton(page, 'Like').click();
  await expect(ratingButton(page, 'Like')).toHaveAttribute('aria-pressed', 'true');
  await expect(guestLine(page)).toHaveCount(0);

  await page.evaluate(() => localStorage.removeItem('guest-rating-line'));
  await page.reload();
  await ratingButton(page, 'Like').click();
  await ratingButton(page, 'Like').click();
  await guestLine(page).getByRole('button', { name: 'Log in' }).click();
  await signInWithSheet(page, request, page.getByRole('dialog'), uniqueEmail('guest-rater'));
  expect(await storedGuestRatings(page)).toBeNull();

  await page.goto('/game/word-finder');
  await expect(ratingButton(page, 'Like')).toHaveAttribute('aria-pressed', 'true');
  await expect(guestLine(page)).toHaveCount(0);
  await ratingButton(page, 'Like').click();
  await expect(ratingButton(page, 'Like')).toHaveAttribute('aria-pressed', 'false');
  await page.reload();
  await expect(ratingButton(page, 'Like')).toHaveAttribute('aria-pressed', 'false');
});

test('signed in, a Like made before the own Rating arrives is kept', async ({ page, request }) => {
  await page.goto('/');
  await signInFromHeader(page, request, uniqueEmail('early-rater'));
  const ownRating = await holdFirstAnswer(page, '**/v1/me/ratings?*');

  await page.goto('/game/word-finder');
  await ownRating.asked;
  await ratingButton(page, 'Like').click();
  await expect(ratingButton(page, 'Like')).toHaveAttribute('aria-pressed', 'true');
  await ownRating.answer();

  await expect(ratingButton(page, 'Like')).toHaveAttribute('aria-pressed', 'true');
  await page.reload();
  await expect(ratingButton(page, 'Like')).toHaveAttribute('aria-pressed', 'true');
});

test("a Guest vote never changes the Account's own Rating, and sign-out clears Guest Ratings", async ({
  page,
  request,
}) => {
  const email = uniqueEmail('rated-before');
  await page.goto('/');
  await signInFromHeader(page, request, email);
  await page.goto('/game/word-finder');
  await expect(ratingButton(page, 'Dislike')).toHaveAttribute('aria-pressed', 'false');
  await ratingButton(page, 'Dislike').click();
  await expect(ratingButton(page, 'Dislike')).toHaveAttribute('aria-pressed', 'true');
  await page.goto('/account');
  await page.getByRole('button', { name: 'Log out', exact: true }).click();
  await expect(page).toHaveURL('/');

  await page.goto('/game/word-finder');
  await expect(ratingButton(page, 'Dislike')).toHaveAttribute('aria-pressed', 'false');
  await ratingButton(page, 'Like').click();
  await expect(ratingButton(page, 'Like')).toHaveAttribute('aria-pressed', 'true');
  await page.route('**/v1/library/merge', (route) => route.abort());
  await page.goto('/');
  await signInByEmailLink(page, request, await openSignIn(page), email);
  await page.unroute('**/v1/library/merge');
  expect(await storedGuestRatings(page)).toContain('word-finder');

  await page.goto('/account');
  await page.getByRole('button', { name: 'Log out', exact: true }).click();
  await expect(page).toHaveURL('/');
  expect(await storedGuestRatings(page)).toBeNull();

  await page.goto('/game/word-finder');
  await expect(ratingButton(page, 'Like')).toHaveAttribute('aria-pressed', 'false');
  await ratingButton(page, 'Like').click();
  await expect(ratingButton(page, 'Like')).toHaveAttribute('aria-pressed', 'true');
  await page.goto('/');
  await signInByEmailLink(page, request, await openSignIn(page), email);
  expect(await storedGuestRatings(page)).toBeNull();

  await page.goto('/game/word-finder');
  await expect(ratingButton(page, 'Dislike')).toHaveAttribute('aria-pressed', 'true');
  await expect(ratingButton(page, 'Like')).toHaveAttribute('aria-pressed', 'false');
});

test('the round Like and Dislike buttons and the Guest bar pass axe', async ({ page }) => {
  await page.goto('/game/word-finder');
  await ratingButton(page, 'Like').click();
  await expect(guestLine(page)).toBeVisible();

  const { violations } = await new AxeBuilder({ page })
    .include('[role="group"][aria-label="Rate this game"]')
    .include('[role="status"]:has(> p)')
    .analyze();
  expect(violations).toEqual([]);
});

test('on a slow network, a quick Like then Dislike keeps the Dislike after a reload', async ({
  page,
  request,
}) => {
  await page.goto('/');
  await signInFromHeader(page, request, uniqueEmail('quick-rater'));
  const releaseLike = await holdFirstRequest(page, '**/v1/ratings/word-finder');

  await page.goto('/game/word-finder');
  await expect(ratingButton(page, 'Like')).toHaveAttribute('aria-pressed', 'false');
  await ratingButton(page, 'Like').click();
  const dislikeSaved = page.waitForResponse(
    (response) => response.url().endsWith('/v1/ratings/word-finder') && response.ok(),
  );
  await ratingButton(page, 'Dislike').click();
  await expect(ratingButton(page, 'Dislike')).toHaveAttribute('aria-pressed', 'true');
  releaseLike();
  await dislikeSaved;
  await page.waitForLoadState('networkidle');

  await page.reload();
  await expect(ratingButton(page, 'Dislike')).toHaveAttribute('aria-pressed', 'true');
  await expect(ratingButton(page, 'Like')).toHaveAttribute('aria-pressed', 'false');
});

test('on a slow network, a Like that fails after a quick Dislike leaves the saved Dislike pressed', async ({
  page,
  request,
}) => {
  await page.goto('/');
  await signInFromHeader(page, request, uniqueEmail('lost-like'));
  let releaseLike = () => {};
  const likeReleased = new Promise<void>((resolve) => (releaseLike = resolve));
  await page.route(
    '**/v1/ratings/word-finder',
    async (route) => {
      await likeReleased;
      await route.abort('connectionreset');
    },
    { times: 1 },
  );

  await page.goto('/game/word-finder');
  await expect(ratingButton(page, 'Like')).toHaveAttribute('aria-pressed', 'false');
  await ratingButton(page, 'Like').click();
  const dislikeSaved = page.waitForResponse(
    (response) => response.url().endsWith('/v1/ratings/word-finder') && response.ok(),
  );
  await ratingButton(page, 'Dislike').click();
  releaseLike();
  await dislikeSaved;

  await expect(ratingButton(page, 'Dislike')).toHaveAttribute('aria-pressed', 'true');
  await page.reload();
  await expect(ratingButton(page, 'Dislike')).toHaveAttribute('aria-pressed', 'true');
});
