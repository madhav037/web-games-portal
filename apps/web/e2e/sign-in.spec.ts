import { expect, type Page, test } from '@playwright/test';
import { blockGameHosts } from './block-game-hosts';
import { comparable, signedInCookie } from './same-html';
import {
  linkMailedTo,
  openSignIn,
  signInByEmailLink,
  signInFromHeader,
  uniqueEmail,
  useFreshClientIp,
} from './sign-in-steps';

const fannedArt = (sheet: ReturnType<Page['getByRole']>) =>
  sheet.locator('[aria-hidden="true"] img');

test.beforeEach(async ({ page }, testInfo) => {
  await blockGameHosts({ page });
  await useFreshClientIp(page, testInfo, '192.0.2');
});

test('under 13 gets a kind answer, can keep playing and is not asked again', async ({ page }) => {
  await page.goto('/');
  const sheet = await openSignIn(page);
  await expect(sheet.getByRole('heading', { name: 'What year were you born?' })).toBeVisible();

  await sheet
    .getByLabel('Year', { exact: true })
    .selectOption(String(new Date().getFullYear() - 8));
  await sheet.getByRole('button', { name: 'Next' }).click();

  await expect(sheet.getByRole('heading', { name: 'Thanks for telling us' })).toBeVisible();
  await expect(sheet.getByRole('textbox')).toHaveCount(0);
  await expect(sheet.getByRole('button', { name: 'I already have an account' })).toHaveCount(0);
  await expect(fannedArt(sheet)).toHaveCount(0);
  await sheet.getByRole('button', { name: 'Keep playing' }).click();
  await expect(sheet).toBeHidden();

  await page.reload();
  const again = await openSignIn(page);
  await expect(again.getByRole('heading', { name: 'Thanks for telling us' })).toBeVisible();
});

test('signs in through the emailed link, shows the avatar and signs out', async ({
  page,
  request,
}) => {
  const email = uniqueEmail('sam');
  await page.goto('/');
  const sheet = await openSignIn(page);
  await expect(fannedArt(sheet)).toHaveCount(0);
  await sheet.getByLabel('Year', { exact: true }).selectOption('1990');
  await sheet.getByRole('button', { name: 'Next' }).click();
  await expect(sheet).toHaveAccessibleName('Log in or create your account');
  await expect(fannedArt(sheet)).toHaveCount(3);
  await sheet.getByLabel('Email').fill(email);
  await sheet.getByRole('button', { name: 'Email me a login link' }).click();
  await expect(sheet.getByRole('heading', { name: 'Check your email' })).toBeVisible();
  await expect(sheet).toContainText(email);

  const link = await linkMailedTo(request, email);
  expect(new URL(link).pathname).toBe('/sign-in/confirm');
  await page.goto(new URL(link).pathname + new URL(link).search);
  await expect(page.getByRole('heading', { name: 'Log in to Playnest' })).toBeVisible();
  await expect(page.getByRole('main').locator('[aria-hidden="true"] img')).toHaveCount(3);
  await expect(page.getByRole('button', { name: 'Log in' })).toHaveCount(1);
  await page.getByRole('main').getByRole('button', { name: 'Log in' }).click();

  await expect(page).toHaveURL('/');
  const avatar = page.getByRole('banner').getByRole('link', { name: 'Your account' });
  await expect(avatar).toHaveText('S');
  await page.reload();
  await expect(avatar).toHaveText('S');
  await expect(page.getByRole('banner').getByRole('button', { name: 'Log in' })).toBeHidden();

  await avatar.click();
  await expect(page).toHaveURL('/account');
  await expect(page.getByRole('main')).toContainText(email);
  await page.getByRole('button', { name: 'Log out', exact: true }).click();

  await expect(page).toHaveURL('/');
  await expect(page.getByRole('banner').getByRole('button', { name: 'Log in' })).toBeVisible();
  await expect(avatar).toBeHidden();
  const me = await page.evaluate(() => fetch('/v1/me').then((response) => response.status));
  expect(me).toBe(401);
});

test('a used link says so to a Player who is logged in, and offers a new one to anyone else', async ({
  page,
  request,
}) => {
  const email = uniqueEmail('used');
  await page.goto('/');
  await page.evaluate(() => localStorage.setItem('age-answer', 'adult'));
  const sheet = await openSignIn(page);
  await sheet.getByLabel('Email').fill(email);
  await sheet.getByRole('button', { name: 'Email me a login link' }).click();
  const link = new URL(await linkMailedTo(request, email));

  await page.goto(link.pathname + link.search);
  await page.getByRole('main').getByRole('button', { name: 'Log in' }).click();
  await expect(page).toHaveURL('/');

  await page.goto(link.pathname + link.search);
  await page.getByRole('main').getByRole('button', { name: 'Log in' }).click();
  await expect(page.getByRole('heading', { name: 'You’re already logged in' })).toBeVisible();
  await expect(page.getByRole('main').getByLabel('Email')).toHaveCount(0);
  await page.getByRole('main').getByRole('link', { name: 'Go to the games' }).click();
  await expect(page).toHaveURL('/');

  await page.context().clearCookies();
  await page.goto(link.pathname + link.search);
  await page.getByRole('main').getByRole('button', { name: 'Log in' }).click();
  await expect(page.getByRole('heading', { name: 'This link has run out' })).toBeVisible();
  await page.getByRole('main').getByLabel('Email').fill(email);
  await page.getByRole('button', { name: 'Send a new link' }).click();
  await expect(page.getByRole('status')).toContainText('A new link is on its way');
});

test('a new Account from a device with no age answer asks the year on the confirm page', async ({
  browser,
  page,
  request,
}, testInfo) => {
  const email = uniqueEmail('new');
  await page.goto('/');
  const sheet = await openSignIn(page);
  await sheet.getByRole('button', { name: 'I already have an account' }).click();
  await sheet.getByLabel('Email').fill(email);
  await sheet.getByRole('button', { name: 'Email me a login link' }).click();
  const link = new URL(await linkMailedTo(request, email));

  const otherDevice = await browser.newPage();
  await useFreshClientIp(otherDevice, testInfo, '192.0.2');
  await otherDevice.goto(link.pathname + link.search);
  await otherDevice.getByRole('main').getByRole('button', { name: 'Log in' }).click();
  await expect(
    otherDevice.getByRole('heading', { name: 'What year were you born?' }),
  ).toBeVisible();
  await otherDevice.getByLabel('Year', { exact: true }).selectOption('1985');
  await otherDevice.getByRole('button', { name: 'Next' }).click();

  await expect(otherDevice).toHaveURL('/');
  await expect(
    otherDevice.getByRole('banner').getByRole('link', { name: 'Your account' }),
  ).toHaveText('N');
  await otherDevice.close();
});

test('a returning Player on a new device logs in without the year question, and is not asked again', async ({
  page,
  request,
  browser,
}, testInfo) => {
  const email = uniqueEmail('back');
  await page.goto('/');
  await signInFromHeader(page, request, email);

  const context = await browser.newContext(testInfo.project.use);
  const phone = await context.newPage();
  await blockGameHosts({ page: phone });
  await useFreshClientIp(phone, testInfo, '192.0.2');
  await phone.goto('/');
  const sheet = await openSignIn(phone);
  await sheet.getByRole('button', { name: 'I already have an account' }).click();
  await expect(sheet.getByRole('link', { name: 'Continue with Google' })).toHaveAttribute(
    'href',
    '/v1/auth/google',
  );
  await signInByEmailLink(phone, request, sheet, email);
  await phone.getByRole('banner').getByRole('link', { name: 'Your account' }).click();
  await phone.getByRole('button', { name: 'Log out', exact: true }).click();
  await expect(phone).toHaveURL('/');

  const again = await openSignIn(phone);
  await expect(again.getByLabel('Email')).toBeVisible();
  await context.close();
});

test('public pages are the same HTML signed in and signed out', async ({ playwright, baseURL }) => {
  const site = baseURL ?? 'http://localhost:3000';
  const signedIn = await playwright.request.newContext({ baseURL: site });
  const signedOut = await playwright.request.newContext({ baseURL: site });
  const cookie = await signedInCookie(signedIn, site);
  expect((await signedIn.get('/v1/me', { headers: { cookie } })).status()).toBe(200);

  for (const path of ['/', '/game/golf-orbit', '/browse']) {
    await signedOut.get(path);
    const without = await (await signedOut.get(path)).text();
    const withCookie = await (await signedIn.get(path, { headers: { cookie } })).text();
    expect(comparable(withCookie)).toEqual(comparable(without));
  }
  await signedIn.dispose();
  await signedOut.dispose();
});

test('a dropped connection after the link was accepted finishes the login on the next tap', async ({
  page,
  request,
}) => {
  const email = uniqueEmail('dropped');
  await page.goto('/');
  await page.evaluate(() => localStorage.setItem('age-answer', 'adult'));
  const sheet = await openSignIn(page);
  await sheet.getByLabel('Email').fill(email);
  await sheet.getByRole('button', { name: 'Email me a login link' }).click();
  const link = new URL(await linkMailedTo(request, email));

  await page.goto(link.pathname + link.search);
  await page.route('**/v1/me', (route) => route.abort('internetdisconnected'), { times: 1 });
  const logIn = page.getByRole('main').getByRole('button', { name: 'Log in' });
  await logIn.click();
  await expect(page.getByRole('main').getByRole('alert')).toContainText("Couldn't reach");

  await logIn.click();
  await expect(page).toHaveURL('/');
  await expect(page.getByRole('banner').getByRole('link', { name: 'Your account' })).toHaveText(
    'D',
  );
});

test('logging in and out in one tab changes the header of another open tab without a reload', async ({
  page,
  request,
}, testInfo) => {
  const header = (tab: Page) => tab.getByRole('banner');
  const other = await page.context().newPage();
  await blockGameHosts({ page: other });
  await useFreshClientIp(other, testInfo, '192.0.2');
  await other.goto('/library');
  await expect(header(other).getByRole('button', { name: 'Log in' })).toBeVisible();

  await page.goto('/');
  await signInFromHeader(page, request, uniqueEmail('two-tabs'));
  await expect(header(other).getByRole('link', { name: 'Your account' })).toBeVisible();
  await expect(header(other).getByRole('button', { name: 'Log in' })).toBeHidden();
  await expect(
    other.getByRole('heading', { name: 'Keep your games on every device' }),
  ).toBeHidden();

  await page.goto('/account');
  await page.getByRole('button', { name: 'Log out', exact: true }).click();
  await expect(page).toHaveURL('/');
  await expect(header(other).getByRole('button', { name: 'Log in' })).toBeVisible();
  await expect(header(other).getByRole('link', { name: 'Your account' })).toBeHidden();
  await other.close();
});
