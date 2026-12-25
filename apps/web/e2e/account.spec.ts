import { type APIRequestContext, expect, type Page, type TestInfo, test } from '@playwright/test';
import { blockGameHosts } from './block-game-hosts';
import {
  linkMailedTo,
  openSignIn,
  playOnThisDevice,
  signInByEmailLink,
  signInFromHeader,
  uniqueEmail,
  useFreshClientIp,
} from './sign-in-steps';

test.beforeEach(async ({ page }, testInfo) => {
  await blockGameHosts({ page });
  await useFreshClientIp(page, testInfo, '100.64.75');
});

const header = (page: Page) => page.getByRole('banner');

test('deleting the Account after confirming signs out and empties the device lists', async ({
  page,
  request,
}) => {
  await page.goto('/');
  await signInFromHeader(page, request, uniqueEmail('delete'));
  await playOnThisDevice(page, 'golf-orbit');

  await page.goto('/account');
  const library = page.getByRole('region', { name: 'Your Library' });
  await expect(library).toContainText('0 Favorites · 1 Recently played');
  await expect(library.getByRole('link', { name: 'Open your Library' })).toHaveAttribute(
    'href',
    '/library',
  );

  const deleteLink = page.getByRole('button', { name: 'Delete my account' });
  await deleteLink.click();
  const confirm = page.getByRole('group', { name: 'Delete your account?' });
  await expect(confirm.getByRole('heading', { name: 'Delete your account?' })).toBeFocused();
  await expect(confirm.getByText('Your Favorites and Recently played')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Log out everywhere' })).toBeHidden();
  await confirm.getByRole('button', { name: 'Keep my account' }).click();
  await expect(confirm).toBeHidden();
  await expect(deleteLink).toBeFocused();

  await deleteLink.click();
  await confirm.getByRole('button', { name: 'Delete my account' }).click();

  await expect(page.getByRole('heading', { name: 'Your account is deleted' })).toBeVisible();
  await expect(header(page).getByRole('button', { name: 'Log in' })).toBeVisible();
  await page.goto('/');
  await expect(page.getByRole('region', { name: 'Keep playing' })).toHaveCount(0);
  await page.goto('/library');
  await expect(page.getByText('Nothing played yet')).toBeVisible();
  await page.goto('/account');
  await expect(page.getByText("You're not logged in on this device.")).toBeVisible();
});

test('signing out everywhere ends the sign-in on the other device too', async ({
  page,
  browser,
  request,
}, testInfo) => {
  const email = uniqueEmail('everywhere');
  await page.goto('/');
  await signInFromHeader(page, request, email);

  const other = await browser.newContext();
  try {
    const laptop = await other.newPage();
    await blockGameHosts({ page: laptop });
    await useFreshClientIp(laptop, testInfo, '100.64.75');
    await laptop.goto('/');
    await signInFromHeader(laptop, request, email);

    await page.goto('/account');
    await page.getByRole('button', { name: 'Log out everywhere' }).click();
    await expect(page).toHaveURL('/');
    await expect(header(page).getByRole('button', { name: 'Log in' })).toBeVisible();

    await laptop.goto('/account');
    await expect(laptop.getByText("You're not logged in on this device.")).toBeVisible();
    await expect(header(laptop).getByRole('button', { name: 'Log in' })).toBeVisible();
  } finally {
    await other.close();
  }
});

test('an account page left open after signing out everywhere says so instead of a network error', async ({
  page,
  browser,
  request,
}, testInfo) => {
  const email = uniqueEmail('stale');
  await page.goto('/');
  await signInFromHeader(page, request, email);
  await page.goto('/account');
  await expect(page.getByRole('region', { name: 'Your Library' })).toBeVisible();

  const other = await browser.newContext();
  try {
    const laptop = await other.newPage();
    await blockGameHosts({ page: laptop });
    await useFreshClientIp(laptop, testInfo, '100.64.75');
    await laptop.goto('/');
    await signInFromHeader(laptop, request, email);
    await laptop.goto('/account');
    await laptop.getByRole('button', { name: 'Log out everywhere' }).click();
    await expect(laptop).toHaveURL('/');
  } finally {
    await other.close();
  }

  await page.getByRole('button', { name: 'Log out everywhere' }).click();
  await expect(page.getByText("You're not logged in on this device.")).toBeVisible();
  await expect(header(page).getByRole('button', { name: 'Log in' })).toBeVisible();
  await expect(page.getByRole('main').getByRole('alert')).toHaveCount(0);
});

test('a second tap on a slow delete still ends on the deleted confirmation', async ({
  page,
  request,
}) => {
  await page.goto('/');
  await signInFromHeader(page, request, uniqueEmail('slow-delete'));
  await page.goto('/account');
  let answering = 0;
  let deletedOnServer = () => {};
  const deleted = new Promise<void>((resolve) => (deletedOnServer = resolve));
  await page.route('**/v1/me?accountId=*', async (route) => {
    if (route.request().method() !== 'DELETE') return route.fallback();
    answering += 1;
    const response = await route.fetch();
    deletedOnServer();
    await new Promise((resolve) => setTimeout(resolve, 2000));
    await route.fulfill({ response });
    answering -= 1;
  });

  await page.getByRole('button', { name: 'Delete my account' }).click();
  const confirmDelete = page
    .getByRole('group', { name: 'Delete your account?' })
    .getByRole('button', { name: 'Delete my account' });
  await confirmDelete.click();
  await deleted;
  await confirmDelete.click({ force: true });
  await expect.poll(() => answering).toBe(0);

  await expect(page.getByRole('heading', { name: 'Your account is deleted' })).toBeVisible();
});

test('an account page open in another tab follows a log out and a log in there', async ({
  page,
  request,
}, testInfo) => {
  const email = uniqueEmail('account-tabs');
  await page.goto('/');
  await signInFromHeader(page, request, email);
  const other = await page.context().newPage();
  await blockGameHosts({ page: other });
  await useFreshClientIp(other, testInfo, '100.64.75');
  await other.goto('/account');
  const library = other.getByRole('region', { name: 'Your Library' });
  await expect(library).toContainText(email);

  await page.goto('/account');
  await page.getByRole('button', { name: 'Log out', exact: true }).click();
  await expect(page).toHaveURL('/');
  await expect(other.getByText("You're not logged in on this device.")).toBeVisible();
  await expect(other.getByText(email)).toHaveCount(0);
  await expect(other.getByRole('button', { name: 'Delete my account' })).toHaveCount(0);

  await signInByEmailLink(page, request, await openSignIn(page), email);
  await expect(library).toContainText(email);
  await other.close();
});

async function logInAnotherAccountInNewTab(
  page: Page,
  request: APIRequestContext,
  email: string,
  testInfo: TestInfo,
) {
  const otherTab = await page.context().newPage();
  await blockGameHosts({ page: otherTab });
  await useFreshClientIp(otherTab, testInfo, '100.64.75');
  await otherTab.goto('/');
  expect(
    await otherTab.evaluate(
      async (address) =>
        (
          await fetch('/v1/auth/email-link', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ email: address, ageConfirmed: true }),
          })
        ).status,
      email,
    ),
  ).toBe(202);
  const link = new URL(await linkMailedTo(request, email));
  await otherTab.goto(link.pathname + link.search);
  await otherTab.getByRole('main').getByRole('button', { name: 'Log in' }).click();
  await expect(otherTab).toHaveURL('/');
  await otherTab.close();
}

async function openAccountPage(page: Page, request: APIRequestContext, email: string) {
  await page.goto('/');
  await signInFromHeader(page, request, email);
  await page.goto('/account');
  const library = page.getByRole('region', { name: 'Your Library' });
  await expect(library).toContainText(email);
  return library;
}

test('an account page left open never deletes an Account signed in later in another tab', async ({
  page,
  request,
}, testInfo) => {
  const later = uniqueEmail('later');
  const library = await openAccountPage(page, request, uniqueEmail('shown'));
  await logInAnotherAccountInNewTab(page, request, later, testInfo);

  await page.getByRole('button', { name: 'Delete my account' }).click();
  await page
    .getByRole('group', { name: 'Delete your account?' })
    .getByRole('button', { name: 'Delete my account' })
    .click();

  await expect(library).toContainText(later);
  await expect(page.getByRole('main').getByRole('alert')).toContainText(
    'You logged in as someone else',
  );
  await expect(page.getByRole('heading', { name: 'Your account is deleted' })).toHaveCount(0);
  await page.goto('/account');
  await expect(page.getByRole('region', { name: 'Your Library' })).toContainText(later);
});

test('an account page left open never logs out everywhere an Account signed in later in another tab', async ({
  page,
  request,
}, testInfo) => {
  const later = uniqueEmail('later-everywhere');
  const library = await openAccountPage(page, request, uniqueEmail('shown-everywhere'));
  await logInAnotherAccountInNewTab(page, request, later, testInfo);

  await page.getByRole('button', { name: 'Log out everywhere' }).click();

  await expect(library).toContainText(later);
  await expect(page).toHaveURL('/account');
  await page.reload();
  await expect(page.getByRole('region', { name: 'Your Library' })).toContainText(later);
});
