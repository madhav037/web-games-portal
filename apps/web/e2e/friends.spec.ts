import AxeBuilder from '@axe-core/playwright';
import { type Browser, expect, type Page, test, type TestInfo } from '@playwright/test';
import { friendsMarker } from '../components/friends/friends-marker';
import { blockGameHosts } from './block-game-hosts';
import {
  signInByEmailLink,
  signInFromHeader,
  uniqueEmail,
  useFreshClientIp,
} from './sign-in-steps';

test.beforeEach(async ({ page }, testInfo) => {
  await blockGameHosts({ page });
  await useFreshClientIp(page, testInfo, '203.0.113');
});

const friendLinkUrl = /https?:\/\/[^/\s]+(\/f\/[a-hjkmnp-z2-9]{8})/;

async function newPlayer(browser: Browser, testInfo: TestInfo): Promise<Page> {
  const context = await browser.newContext(testInfo.project.use);
  const page = await context.newPage();
  await blockGameHosts({ page });
  await useFreshClientIp(page, testInfo, '203.0.113');
  return page;
}

async function signedIn(
  page: Page,
  request: Parameters<typeof signInFromHeader>[1],
  label: string,
) {
  await page.goto('/');
  await signInFromHeader(page, request, uniqueEmail(label));
}

async function nameInSheet(page: Page, chatName: string, save: string) {
  const sheet = page.getByRole('dialog', { name: 'Pick a chat name' });
  await sheet.getByLabel('Chat name').fill(chatName);
  await sheet.getByRole('button', { name: save }).click();
  await expect(sheet).toBeHidden();
}

async function makeFriendLink(page: Page, chatName: string): Promise<string> {
  await page.goto('/friends');
  await expect(page.getByRole('heading', { name: 'No friends here yet' })).toBeVisible();
  await page.getByRole('button', { name: 'Add a friend' }).first().click();
  await nameInSheet(page, chatName, 'Save and make link');
  const sheet = page.getByRole('dialog', { name: 'Your friend link' });
  await expect(sheet.getByText(friendLinkUrl)).toBeVisible();
  const path = friendLinkUrl.exec((await sheet.textContent()) ?? '')?.[1] ?? '';
  await sheet.getByRole('button', { name: 'Copy link' }).click();
  await expect(sheet.getByRole('status')).toHaveText(/Link copied|Couldn't copy/);
  await sheet.getByRole('button', { name: 'Close' }).click();
  return path;
}

async function expectOnlyFriend(page: Page, chatName: string) {
  const list = page.getByRole('list', { name: 'Your friends' });
  await expect(list.getByRole('listitem')).toHaveCount(1);
  await expect(list.getByText(chatName, { exact: true })).toBeVisible();
}

test('two Accounts: A makes a Friend link, B opens it and accepts, and both see each other on /friends', async ({
  page,
  request,
  browser,
}, testInfo) => {
  await signedIn(page, request, 'friend-a');
  const link = await makeFriendLink(page, 'Mia');

  const friend = await newPlayer(browser, testInfo);
  await signedIn(friend, request, 'friend-b');
  await friend.goto(link);
  const request_ = friend.getByRole('heading', { level: 1, name: 'Mia wants to be friends' });
  await expect(request_).toBeVisible();
  expect((await new AxeBuilder({ page: friend }).analyze()).violations).toEqual([]);
  await friend.getByRole('button', { name: 'Accept' }).click();
  await nameInSheet(friend, 'Leo', 'Save and accept');

  await expect(
    friend.getByRole('heading', { level: 1, name: 'You and Mia are friends' }),
  ).toBeVisible();
  await friend.getByRole('link', { name: 'Open Friends' }).click();
  await expectOnlyFriend(friend, 'Mia');
  await page.reload();
  await expectOnlyFriend(page, 'Leo');
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

  await friend.goto(link);
  await expect(
    friend.getByRole('heading', { level: 1, name: 'This link no longer works' }),
  ).toBeVisible();
});

test('a Guest opening a Friend link signs in and comes back to the request', async ({
  page,
  request,
  browser,
}, testInfo) => {
  const sender = await newPlayer(browser, testInfo);
  await signedIn(sender, request, 'friend-sender');
  const link = await makeFriendLink(sender, 'Ada');

  await page.goto(link);
  await expect(
    page.getByRole('heading', { level: 1, name: 'A friend sent you a friend link' }),
  ).toBeVisible();
  await expect(page.getByRole('main')).not.toContainText('Ada');
  await page.getByRole('main').getByRole('button', { name: 'Sign in' }).click();
  const sheet = page.getByRole('dialog');
  await sheet.getByLabel('Year', { exact: true }).selectOption('1990');
  await sheet.getByRole('button', { name: 'Next' }).click();
  await expect(sheet.getByRole('heading', { name: 'Sign in to add friends' })).toBeVisible();
  await signInByEmailLink(page, request, sheet, uniqueEmail('friend-guest'), link);

  await expect(
    page.getByRole('heading', { level: 1, name: 'Ada wants to be friends' }),
  ).toBeVisible();
});

test('/friends and /f/<code> are noindex, and their server HTML holds no Chat name', async ({
  page,
  request,
}) => {
  await signedIn(page, request, 'friend-html');
  const link = await makeFriendLink(page, 'Secretname');

  for (const path of ['/friends', link]) {
    const html = await (await request.get(path)).text();
    expect(html).not.toContain('Secretname');
    await page.goto(path);
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
  }
});

test('the account page links to Friends', async ({ page, request }) => {
  await signedIn(page, request, 'friend-account');
  await page.goto('/account');

  await page.getByRole('link', { name: 'Open Friends' }).click();

  await expect(page).toHaveURL(/\/friends$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Friends');
});

test('the Friends page loads the friends code, so the first-load check on / and the Game page can see it', async ({
  page,
}) => {
  const friendsLoaded = page.waitForResponse(
    async (response) =>
      response.request().resourceType() === 'script' &&
      (await response.text()).includes(friendsMarker),
  );

  await page.goto('/friends');

  await friendsLoaded;
  await expect(page.getByRole('heading', { name: 'Sign in to see your friends' })).toBeVisible();
});
