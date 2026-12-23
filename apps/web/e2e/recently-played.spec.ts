import { type Browser, expect, type Page, test, type TestInfo } from '@playwright/test';
import { blockGameHosts } from './block-game-hosts';
import { holdFirstAnswer } from './held-answer';
import { playOnThisDevice, signInFromHeader, uniqueEmail, useFreshClientIp } from './sign-in-steps';

test.beforeEach(async ({ page }, testInfo) => {
  await blockGameHosts({ page });
  await useFreshClientIp(page, testInfo, '100.64.74');
});

const keepPlaying = (page: Page) => page.getByRole('region', { name: 'Keep playing' });
const recentlyPlayed = (page: Page) =>
  page.getByRole('region', { name: 'Recently played' }).getByRole('listitem');

async function secondDevice(browser: Browser, testInfo: TestInfo) {
  const other = await browser.newContext();
  const page = await other.newPage();
  await blockGameHosts({ page });
  await useFreshClientIp(page, testInfo, '100.64.74');
  return { other, page };
}

test("a Guest's Games join the Account at sign-in and show on another signed-in device", async ({
  page,
  browser,
  request,
}, testInfo) => {
  const email = uniqueEmail('recent');
  await playOnThisDevice(page, 'golf-orbit');
  await page.goto('/');
  await signInFromHeader(page, request, email);

  const { other, page: laptop } = await secondDevice(browser, testInfo);
  try {
    await laptop.goto('/');
    await signInFromHeader(laptop, request, email);
    await laptop.goto('/library');
    await expect(recentlyPlayed(laptop)).toHaveText(['Golf Orbit']);
    await expect(laptop.getByText('on every device you log in on.')).toBeVisible();

    await playOnThisDevice(laptop, 'master-chess');
  } finally {
    await other.close();
  }

  await page.goto('/');
  await expect(keepPlaying(page).getByRole('link')).toHaveText(['Master Chess', 'Golf Orbit']);
  await expect(keepPlaying(page).getByRole('button', { name: 'Clear' })).toBeHidden();
});

test('signing out empties Keep playing on this device', async ({ page, request }) => {
  await page.goto('/');
  await signInFromHeader(page, request, uniqueEmail('sign-out'));
  await playOnThisDevice(page, 'golf-orbit');
  await page.goto('/');
  await expect(keepPlaying(page).getByRole('link')).toHaveText(['Golf Orbit']);

  await page.goto('/account');
  await page.getByRole('button', { name: 'Log out', exact: true }).click();
  await expect(page).toHaveURL('/');

  await expect(keepPlaying(page)).toHaveCount(0);
  await page.reload();
  await expect(keepPlaying(page)).toHaveCount(0);
  await page.goto('/library');
  await expect(page.getByText('Nothing played yet')).toBeVisible();
});

test('a Library read still on its way at log out does not bring Keep playing back', async ({
  page,
  request,
}) => {
  await page.goto('/');
  await signInFromHeader(page, request, uniqueEmail('late-library'));
  await playOnThisDevice(page, 'golf-orbit');
  const library = await holdFirstAnswer(page, '**/v1/library');
  let leaveHome = () => {};
  const homeHeld = new Promise<void>((resolve) => (leaveHome = resolve));
  await page.route(
    (url) => url.pathname === '/' && url.searchParams.has('_rsc'),
    async (route) => {
      await homeHeld;
      await route.continue();
    },
  );

  await page.goto('/account');
  await library.asked;
  await page.getByRole('button', { name: 'Log out', exact: true }).click();
  await expect.poll(() => page.evaluate(() => localStorage.getItem('signed-in'))).toBeNull();
  await library.answer();
  leaveHome();
  await expect(page).toHaveURL('/');

  await expect(keepPlaying(page)).toHaveCount(0);
  await page.reload();
  await expect(keepPlaying(page)).toHaveCount(0);
});
