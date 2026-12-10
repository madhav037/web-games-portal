import { type APIRequestContext, expect, type Page, test } from '@playwright/test';
import { blockGameHosts } from './block-game-hosts';
import {
  comparableHtml,
  signedInCookie,
  signInFromHeader,
  uniqueEmail,
  useFreshClientIp,
} from './sign-in-steps';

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
  const cookie = await signedInCookie(request, site, ip);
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

  const signedOut = await playwright.request.newContext({ baseURL: site });
  const path = `/game/${slug}`;
  const without = await (await signedOut.get(path)).text();
  const withCookie = await (
    await raters.get(path, { headers: { cookie: cookies[0] ?? '' } })
  ).text();
  expect(without).toContain('75% liked');
  expect(comparableHtml(withCookie)).toEqual(comparableHtml(without));
  await raters.dispose();
  await signedOut.dispose();
});
