import { expect, test } from '@playwright/test';
import { blockGameHosts } from './block-game-hosts';
import {
  chatDrawer,
  joinAsFriend,
  leaveRoom,
  makeRoom,
  messages,
  openChatButton,
  openChatOnPhones,
  panel,
  pickChatName,
  roomTab,
  say,
  showMembers,
} from './room-steps';
import { openSignIn, useFreshClientIp } from './sign-in-steps';

test.beforeEach(async ({ page }, testInfo) => {
  await blockGameHosts({ page });
  await useFreshClientIp(page, testInfo, '198.51.100');
});

test('what a member types while the last message is still sending stays, and a refused message comes back', async ({
  page,
  request,
}) => {
  await makeRoom(page, request);
  await pickChatName(page, 'Mia');
  const field = panel(page).getByLabel('Message your friends');
  await page.route('**/v1/rooms/*/messages', async (route) => {
    if (route.request().method() === 'POST') await new Promise((done) => setTimeout(done, 1200));
    await route.continue();
  });

  await field.fill('one');
  await panel(page).getByRole('button', { name: 'Send' }).click();
  await field.fill('my next message');
  await expect(messages(page)).toContainText('one');
  await expect(field).toHaveValue('my next message');

  await field.fill('see bad.com');
  await panel(page).getByRole('button', { name: 'Send' }).click();
  await expect(panel(page)).toContainText("links can't be shared in rooms");
  await expect(field).toHaveValue('see bad.com');

  await field.fill('a'.repeat(500));
  await expect(panel(page)).toContainText('the longest a message can be: 500 letters');
});

test('a new message does not move a member who is reading old ones, and one tap goes to the newest', async ({
  page,
  request,
  browser,
}, testInfo) => {
  test.setTimeout(90_000);
  const code = await makeRoom(page, request);
  await pickChatName(page, 'Mia');
  const friend = await joinAsFriend(browser, testInfo, request, code);
  for (const line of [1, 2, 3, 4]) await say(page, `${line} ${'a long story '.repeat(30)}`);
  const top = () => messages(page).evaluate((log) => log.scrollTop);
  await expect(messages(page)).toContainText('4 a long story');
  await messages(page).evaluate((log) => log.scrollTo({ top: 0 }));
  await expect.poll(top).toBe(0);

  await say(friend, 'the newest one');
  const jump = panel(page).getByRole('button', { name: 'New messages' });
  await expect(jump).toBeVisible();
  expect(await top()).toBe(0);
  await jump.click();
  await expect(messages(page).getByText('the newest one')).toBeInViewport();
  await expect(jump).toHaveCount(0);
  await friend.context().close();
});

test('the room says who joined, who left and who the owner is now, and a member can change their chat name', async ({
  page,
  request,
  browser,
}, testInfo) => {
  const code = await makeRoom(page, request);
  await pickChatName(page, 'Mia');
  const friend = await joinAsFriend(browser, testInfo, request, code);
  await expect(panel(page)).toContainText('Leo joined.');

  await leaveRoom(page, 'Leo becomes the owner.');
  await expect(panel(friend)).toContainText('Mia left. You are the owner now.');

  await showMembers(friend);
  await panel(friend).getByRole('button', { name: 'Change name' }).click();
  await panel(friend).getByLabel('Chat name', { exact: true }).fill('fuck you');
  await panel(friend).getByRole('button', { name: 'Save name' }).click();
  await expect(panel(friend).getByRole('alert')).toContainText('nothing rude');
  await panel(friend).getByLabel('Chat name', { exact: true }).fill('Leona');
  await panel(friend).getByRole('button', { name: 'Save name' }).click();
  await expect(panel(friend).getByRole('list', { name: 'Members' })).toContainText('Leona');
  await friend.context().close();
});

test('a member who loses the connection is told at once', async ({ page, request, context }) => {
  await makeRoom(page, request);
  await pickChatName(page, 'Mia');
  await expect(panel(page)).toBeVisible();
  await context.setOffline(true);
  await expect(panel(page)).toContainText("You're offline.");
  await context.setOffline(false);
  await expect(panel(page)).not.toContainText("You're offline.");
});

test('Escape closes the Leave question and puts the focus back on Leave', async ({
  page,
  request,
}) => {
  await makeRoom(page, request);
  await pickChatName(page, 'Mia');
  await openChatOnPhones(page);
  const leave = panel(page).getByRole('button', { name: 'Leave room' }).first();
  await leave.click();
  const question = panel(page).getByRole('group', { name: 'Leave room' });
  await expect(question).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(question).toHaveCount(0);
  await expect(panel(page)).toBeVisible();
  await expect(leave).toBeFocused();
});

test('a damaged login link offers a new one, and a wrong email address is named as the problem', async ({
  page,
}) => {
  await page.goto('/sign-in/confirm?token=abc');
  await page.getByRole('main').getByRole('button', { name: 'Log in' }).click();
  await expect(page.getByRole('heading', { name: 'This link has run out' })).toBeVisible();

  await page.goto('/');
  const sheet = await openSignIn(page);
  await sheet.getByRole('button', { name: 'I already have an account' }).click();
  await sheet.getByLabel('Email').fill('foo@bar');
  await sheet.getByRole('button', { name: 'Email me a login link' }).click();
  await expect(sheet.getByRole('alert')).toContainText("email address doesn't look right");
});

test.describe('on a phone', () => {
  test.skip(({ isMobile }) => !isMobile, 'phone layout only');

  test('sideways the chat sits beside the Game, with the Friends tab in reach', async ({
    page,
    request,
  }) => {
    await makeRoom(page, request);
    await pickChatName(page, 'Mia');
    await chatDrawer(page).getByRole('button', { name: 'Close room chat' }).tap();
    for (const height of [390, 320]) {
      await page.setViewportSize({ width: 840, height });
      await openChatButton(page).tap();
      await expect.poll(async () => (await chatDrawer(page).boundingBox())?.x).toBeGreaterThan(400);
      await expect(roomTab(page, 'Friends')).toBeInViewport();
      await expect(panel(page).getByLabel('Message your friends')).toBeInViewport({ ratio: 1 });
      await chatDrawer(page).getByRole('button', { name: 'Close room chat' }).tap();
    }
  });

  test('a closed room says so before the chat is opened', async ({ page, request }) => {
    const code = await makeRoom(page, request);
    await pickChatName(page, 'Mia');
    await leaveRoom(page, 'You are the last one here');
    await page.goto(`/r/${code}`);
    await expect(openChatButton(page)).toContainText('This room has closed');
  });

  test('the header stays on one line with the promises below it on common phones', async ({
    page,
  }) => {
    for (const width of [360, 390, 412]) {
      await page.setViewportSize({ width, height: 800 });
      await page.goto('/friends');
      const height = (await page.getByRole('banner').boundingBox())?.height ?? Infinity;
      expect(height, `at ${width} px`).toBeLessThan(100);
    }
  });
});
