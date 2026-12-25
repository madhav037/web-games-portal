import AxeBuilder from '@axe-core/playwright';
import { type Browser, expect, type Page, test, type TestInfo } from '@playwright/test';
import { friendsMarker } from '../components/friends/friends-marker';
import { blockGameHosts } from './block-game-hosts';
import { holdFirstAnswer, holdFirstRequest } from './held-answer';
import {
  blockInRoom,
  memberMenu,
  openChatOnPhones,
  panel,
  showMembers,
  uniqueChatName,
} from './room-steps';
import { runSql } from './run-sql';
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
  await page.getByRole('button', { name: 'Add a friend' }).click();
  await nameInSheet(page, chatName, 'Save and make link');
  const path = await shownLink(page);
  await page.getByRole('button', { name: 'Copy link' }).click();
  await expect(
    page.getByRole('status').filter({ hasText: /Link copied|Couldn't copy/ }),
  ).toBeVisible();
  return path;
}

async function shownLink(page: Page): Promise<string> {
  await expect(page.getByRole('heading', { level: 2, name: 'Your friend link' })).toBeVisible();
  const link = page.getByText(friendLinkUrl);
  await expect(link).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  return friendLinkUrl.exec((await link.textContent()) ?? '')?.[1] ?? '';
}

async function linkFromScreen(page: Page): Promise<string> {
  await page.getByRole('button', { name: 'Add a friend' }).click();
  return shownLink(page);
}

async function befriended(page: Page, friend: Page, senderName: string, friendName: string) {
  const link = await makeFriendLink(page, senderName);
  await friend.goto(link);
  await friend.getByRole('button', { name: 'Accept' }).click();
  await nameInSheet(friend, friendName, 'Save and accept');
  await expect(
    friend.getByRole('heading', { level: 1, name: `You and ${senderName} are friends` }),
  ).toBeVisible();
}

const linkHeading = (page: Page, name: string) => page.getByRole('heading', { level: 1, name });

async function expectNoFriends(page: Page) {
  await page.goto('/friends');
  await expect(page.getByRole('heading', { name: 'No friends here yet' })).toBeVisible();
}

const friendRows = (page: Page) =>
  page
    .getByRole('list', { name: /^(Playing now|Online|Everyone else) \d+$/ })
    .getByRole('listitem');

async function expectOnlyFriend(page: Page, chatName: string) {
  await expect(friendRows(page)).toHaveCount(1);
  await expect(friendRows(page).getByText(chatName, { exact: true }).first()).toBeVisible();
}

const friendGroupNames = {
  Online: /^Online \d+$/,
  'Playing now': /^Playing now \d+$/,
  'Everyone else': /^Everyone else \d+$/,
};

const friendGroup = (page: Page, title: keyof typeof friendGroupNames) =>
  page.getByRole('list', { name: friendGroupNames[title] });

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
  await expect(
    friend.getByRole('heading', { level: 2, name: 'What being friends means' }),
  ).toBeVisible();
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

test('B declines A’s link: B sees Declined, the link stops working and neither lists the other', async ({
  page,
  request,
  browser,
}, testInfo) => {
  await signedIn(page, request, 'decline-a');
  const link = await makeFriendLink(page, 'Mia');
  await expect(page.getByRole('list', { name: 'Links waiting to be opened' })).toBeVisible();
  const friend = await newPlayer(browser, testInfo);
  await signedIn(friend, request, 'decline-b');

  await friend.goto(link);
  await friend.getByRole('button', { name: 'Decline', exact: true }).click();

  await expect(linkHeading(friend, 'Declined')).toBeVisible();
  await expect(friend.getByText("Mia isn't told.")).toBeVisible();
  await expectNoFriends(friend);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'No friends here yet' })).toBeVisible();
  await expect(page.getByRole('list', { name: 'Links waiting to be opened' })).toBeHidden();
  await friend.goto(link);
  await expect(linkHeading(friend, 'This link no longer works')).toBeVisible();
  await expect(friend.getByRole('link', { name: 'Add a friend' })).toBeVisible();
});

test('A cancels an open link on /friends and B then sees "This link no longer works"', async ({
  page,
  request,
  browser,
}, testInfo) => {
  await signedIn(page, request, 'cancel-a');
  const link = await makeFriendLink(page, 'Mia');
  const code = link.slice('/f/'.length);
  const open = page.getByRole('list', { name: 'Links waiting to be opened' });
  await expect(open.getByRole('listitem')).toHaveCount(1);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

  await open.getByRole('button', { name: `Cancel link ${code}` }).click();

  await expect(open).toBeHidden();
  const friend = await newPlayer(browser, testInfo);
  await signedIn(friend, request, 'cancel-b');
  await friend.goto(link);
  await expect(linkHeading(friend, 'This link no longer works')).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'No friends here yet' })).toBeVisible();
  await expect(open).toBeHidden();
});

test('A removes B with the Remove button on B’s row, and B no longer lists A after a reload', async ({
  page,
  request,
  browser,
}, testInfo) => {
  await signedIn(page, request, 'remove-a');
  const friend = await newPlayer(browser, testInfo);
  await signedIn(friend, request, 'remove-b');
  await befriended(page, friend, 'Mia', 'Leo');
  await friend.goto('/friends');
  await expectOnlyFriend(friend, 'Mia');
  await page.reload();
  await expectOnlyFriend(page, 'Leo');

  await expect(
    page.getByRole('heading', { level: 2, name: /^(Online|Everyone else) 1$/ }),
  ).toBeVisible();
  const remove = friendRows(page).getByRole('button', { name: 'Remove Leo' });
  await remove.click();
  const confirm = page.getByRole('group', { name: 'Remove Leo' });
  await confirm.getByRole('button', { name: 'Cancel' }).click();
  await expect(confirm).toBeHidden();
  await expect(remove).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(confirm).toContainText("You'll both leave each other's list.");
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await confirm.getByRole('button', { name: 'Remove' }).click();

  await expect(page.getByRole('heading', { name: 'No friends here yet' })).toBeVisible();
  await expect(page.getByRole('main')).toBeFocused();
  await friend.reload();
  await expect(friend.getByRole('heading', { name: 'No friends here yet' })).toBeVisible();
});

test("two Accounts: A blocks B from /friends, each leaves the other's list, and B's old link no longer works for A", async ({
  page,
  request,
  browser,
}, testInfo) => {
  await signedIn(page, request, 'block-a');
  const friend = await newPlayer(browser, testInfo);
  await signedIn(friend, request, 'block-b');
  await befriended(page, friend, 'Mia', 'Leo');
  await friend.goto('/friends');
  const oldLink = await linkFromScreen(friend);
  await page.reload();
  await expectOnlyFriend(page, 'Leo');

  const block = friendRows(page).getByRole('button', { name: 'Block Leo' });
  await block.click();
  const confirm = page.getByRole('group', { name: 'Block Leo' });
  await confirm.getByRole('button', { name: 'Cancel' }).click();
  await expect(confirm).toBeHidden();
  await expect(block).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(confirm).toContainText("Leo isn't told.");
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await confirm.getByRole('button', { name: 'Block' }).click();

  await expect(page.getByRole('heading', { name: 'No friends here yet' })).toBeVisible();
  await expect(friend.getByRole('heading', { name: 'No friends here yet' })).toBeVisible();
  await friend.reload();
  await expect(friend.getByRole('heading', { name: 'No friends here yet' })).toBeVisible();
  await page.goto(oldLink);
  await expect(linkHeading(page, 'This link no longer works')).toBeVisible();
});

test("B declines and blocks A's link, and A's next link no longer works for B", async ({
  page,
  request,
  browser,
}, testInfo) => {
  await signedIn(page, request, 'decline-block-a');
  const link = await makeFriendLink(page, 'Mia');
  const friend = await newPlayer(browser, testInfo);
  await signedIn(friend, request, 'decline-block-b');

  await friend.goto(link);
  await friend.getByRole('button', { name: 'Decline and block' }).click();

  await expect(linkHeading(friend, 'Declined')).toBeVisible();
  await friend.goto(await linkFromScreen(page));
  await expect(linkHeading(friend, 'This link no longer works')).toBeVisible();
});

test('while chat is paused, Add a friend and accepting say so, and the Friends list still loads', async ({
  page,
  request,
  browser,
}, testInfo) => {
  const pausedName = uniqueChatName('Paused');
  await signedIn(page, request, 'paused-a');
  const link = await makeFriendLink(page, 'Mia');
  const friend = await newPlayer(browser, testInfo);
  await signedIn(friend, request, 'paused-b');
  await makeFriendLink(friend, pausedName);
  runSql(
    `UPDATE users SET chat_paused_until = now() + interval '1 day' WHERE chat_name = '${pausedName}'`,
  );

  await friend.getByRole('button', { name: 'Add a friend' }).first().click();
  const said = friend.getByText(/^Chat is paused until .+ Your friends list still works\.$/);
  await expect(said).toHaveRole('alert');
  await friend.goto(link);
  await friend.getByRole('button', { name: 'Accept' }).click();
  await expect(linkHeading(friend, 'Chat is paused')).toBeVisible();
  expect((await new AxeBuilder({ page: friend }).analyze()).violations).toEqual([]);
});

test('the link page says "This is your link" to its sender and "already friends" to a Friend', async ({
  page,
  request,
  browser,
}, testInfo) => {
  await signedIn(page, request, 'states-a');
  const friend = await newPlayer(browser, testInfo);
  await signedIn(friend, request, 'states-b');
  await befriended(page, friend, 'Mia', 'Leo');
  await page.goto('/friends');
  const second = await linkFromScreen(page);

  await page.goto(second);
  await expect(linkHeading(page, 'This is your link')).toBeVisible();
  await expect(page.getByText('You can cancel it on your Friends screen.')).toBeVisible();
  await friend.goto(second);
  await expect(linkHeading(friend, "You're already friends with Mia")).toBeVisible();
  await expect(friend.getByRole('link', { name: 'Open Friends' })).toBeVisible();
});

test('accepting when one side has 200 Friends shows "Friends list full", and Decline still works', async ({
  page,
  request,
  browser,
}, testInfo) => {
  const fullName = uniqueChatName('Full');
  await signedIn(page, request, 'limit-a');
  const link = await makeFriendLink(page, 'Mia');
  const friend = await newPlayer(browser, testInfo);
  await signedIn(friend, request, 'limit-b');
  await makeFriendLink(friend, fullName);
  runSql(`WITH me AS (SELECT id FROM users WHERE chat_name = '${fullName}'),
    pals AS (INSERT INTO users (adult_confirmed_at, updated_at, chat_name)
      SELECT now(), now(), 'Pal ' || n FROM generate_series(1, 200) AS n RETURNING id)
    INSERT INTO friendships (user_a_id, user_b_id)
      SELECT LEAST(me.id, pals.id), GREATEST(me.id, pals.id) FROM me, pals`);

  await friend.goto(link);
  await friend.getByRole('button', { name: 'Accept' }).click();

  await expect(linkHeading(friend, 'Friends list full')).toBeVisible();
  await expect(friend.getByText('You or Mia already have 200 friends')).toBeVisible();
  await friend.getByRole('button', { name: 'Decline' }).click();
  await expect(linkHeading(friend, 'Declined')).toBeVisible();
});

test('reading Friend links too fast shows "Slow down"', async ({
  page,
  request,
  browser,
}, testInfo) => {
  await signedIn(page, request, 'slow-a');
  const link = await makeFriendLink(page, 'Mia');
  const friend = await newPlayer(browser, testInfo);
  await signedIn(friend, request, 'slow-b');
  const api = `/v1/friend-links/${link.slice('/f/'.length)}`;
  for (let read = 1; read <= 60; read += 1) {
    expect((await friend.request.get(api)).status()).toBe(200);
  }

  await friend.goto(link);

  await expect(linkHeading(friend, 'Slow down')).toBeVisible();
  await expect(friend.getByRole('link', { name: 'Back to games' })).toBeVisible();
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
  await page.getByRole('main').getByRole('button', { name: 'Log in' }).click();
  const sheet = page.getByRole('dialog');
  await sheet.getByLabel('Year', { exact: true }).selectOption('1990');
  await sheet.getByRole('button', { name: 'Next' }).click();
  await expect(sheet.getByRole('heading', { name: 'Log in to add friends' })).toBeVisible();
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
  await expect(page.getByRole('heading', { name: 'Log in to see your friends' })).toBeVisible();
});

test('two Accounts: B starts with activity off, and once B turns it on A sees B in a room, then playing, then nothing once B turns it off, all without reloading', async ({
  page,
  request,
  browser,
}, testInfo) => {
  test.setTimeout(120_000);
  const [mia, leo] = [uniqueChatName('Mia'), uniqueChatName('Leo')];
  await signedIn(page, request, 'presence-a');
  const friend = await newPlayer(browser, testInfo);
  await signedIn(friend, request, 'presence-b');
  await befriended(page, friend, mia, leo);
  await page.goto('/friends');
  const row = friendRows(page).filter({ hasText: leo });
  await expect(row).toBeVisible();
  await expect(row.getByText(/Online|Playing|In a room/)).toHaveCount(0);
  await expect(friendGroup(page, 'Everyone else')).toContainText(leo);

  const renewed = friend.waitForResponse(
    (response) =>
      response.request().method() === 'PUT' &&
      new URL(response.url()).pathname === '/v1/me/presence',
  );
  await friend.goto('/friends');
  const activity = friend.getByRole('switch', { name: 'Show my activity to friends' });
  await expect(activity).toHaveAttribute('aria-checked', 'false');
  expect((await renewed).status()).toBe(204);
  await page.reload();
  await expect(row).toBeVisible();
  await expect(row.getByText(/Online|Playing|In a room/)).toHaveCount(0);
  await activity.click();
  await expect(activity).toHaveAttribute('aria-checked', 'true');
  await expect(row.getByText('Online')).toBeVisible({ timeout: 15_000 });

  await friend.goto('/game/golf-orbit');
  await friend.getByRole('button', { name: 'Play with friends' }).click();
  await friend
    .getByRole('dialog', { name: 'Your room is ready' })
    .getByRole('button', {
      name: 'Start playing',
    })
    .click();
  await expect(row.getByText('In a room · Golf Orbit')).toBeVisible({ timeout: 15_000 });
  await expect(friendGroup(page, 'Playing now')).toContainText(leo);
  await expect(friendGroup(page, 'Everyone else')).toHaveCount(0);
  await expect(page.getByRole('status').filter({ hasText: `${leo}: In a room` })).toBeAttached();
  expect(await row.textContent()).not.toMatch(/\/r\/|[a-hjkmnp-z2-9]{8}/);

  const calls: string[] = [];
  const sockets: string[] = [];
  friend.on('request', (sent) => {
    const { pathname } = new URL(sent.url());
    if (pathname.startsWith('/v1/')) calls.push(`${sent.method()} ${pathname}`);
  });
  friend.on('websocket', (socket) => sockets.push(socket.url()));
  await friend.goto('/game/master-chess');
  await expect(row.getByText(/^Playing Master Chess/i)).toBeVisible({ timeout: 15_000 });
  expect(calls).toContain('PUT /v1/library/history/master-chess');
  expect(calls.filter((call) => /presence|realtime-ticket/.test(call))).toEqual([]);
  expect(sockets).toEqual([]);

  const online = friend.waitForResponse(
    (response) =>
      response.request().method() === 'PUT' &&
      new URL(response.url()).pathname === '/v1/me/presence',
  );
  await friend.goto('/friends');
  await expect(activity).toHaveAttribute('aria-checked', 'true');
  expect((await online).status()).toBe(204);
  await page.reload();
  await expect(row.getByText(/^Playing Master Chess/i)).toBeVisible();
  await expect(friendGroup(page, 'Playing now')).toContainText(leo);
  await activity.click();
  await expect(activity).toHaveAttribute('aria-checked', 'false');
  await expect(friend.getByText(/Friends don.t see when you.re on/)).toBeVisible();
  await expect(row.getByText(/Online|Playing|In a room/)).toHaveCount(0, { timeout: 15_000 });
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  expect((await new AxeBuilder({ page: friend }).analyze()).violations).toEqual([]);

  await friend.reload();
  await expect(activity).toHaveAttribute('aria-checked', 'false');
  await page.reload();
  await expect(row.getByText(/Online|Playing|In a room/)).toHaveCount(0);
});

test('a Friend added or removed on another device appears or leaves /friends without reloading', async ({
  page,
  request,
  browser,
}, testInfo) => {
  const [mia, leo] = [uniqueChatName('Mia'), uniqueChatName('Leo')];
  await signedIn(page, request, 'live-a');
  const link = await makeFriendLink(page, mia);
  await page.goto('/friends');
  await expect(page.getByRole('heading', { name: 'No friends here yet' })).toBeVisible();

  const friend = await newPlayer(browser, testInfo);
  await signedIn(friend, request, 'live-b');
  await friend.goto(link);
  await friend.getByRole('button', { name: 'Accept' }).click();
  await nameInSheet(friend, leo, 'Save and accept');
  await expectOnlyFriend(page, leo);

  await friend.goto('/friends');
  await friend.getByRole('button', { name: `Remove ${mia}` }).click();
  await friend.getByRole('button', { name: 'Remove', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'No friends here yet' })).toBeVisible();
});

test('two Accounts: B deletes the Account and disappears from A’s /friends without reloading', async ({
  page,
  request,
  browser,
}, testInfo) => {
  const [mia, leo] = [uniqueChatName('Mia'), uniqueChatName('Leo')];
  await signedIn(page, request, 'erase-a');
  const friend = await newPlayer(browser, testInfo);
  await signedIn(friend, request, 'erase-b');
  await befriended(page, friend, mia, leo);
  await page.goto('/friends');
  await expectOnlyFriend(page, leo);

  await friend.goto('/account');
  await friend.getByRole('button', { name: 'Delete my account' }).click();
  await friend
    .getByRole('group', { name: 'Delete your account?' })
    .getByRole('button', { name: 'Delete my account' })
    .click();
  await expect(friend.getByRole('heading', { name: 'Your account is deleted' })).toBeVisible();

  await expect(page.getByRole('heading', { name: 'No friends here yet' })).toBeVisible();
  await friend.context().close();
});

test('two Accounts with activity off: B invites A from the room invite sheet, A sees it on /friends without reloading, and Join puts A in the room', async ({
  page,
  request,
  browser,
}, testInfo) => {
  test.setTimeout(120_000);
  const [mia, leo] = [uniqueChatName('Mia'), uniqueChatName('Leo')];
  await signedIn(page, request, 'room-invite-a');
  const friend = await newPlayer(browser, testInfo);
  await signedIn(friend, request, 'room-invite-b');
  await befriended(page, friend, mia, leo);
  await page.goto('/friends');
  await expectOnlyFriend(page, leo);
  await expect(page.getByRole('switch', { name: 'Show my activity to friends' })).toHaveAttribute(
    'aria-checked',
    'false',
  );

  await friend.goto('/game/golf-orbit');
  await friend.getByRole('button', { name: 'Play with friends' }).click();
  const sheet = friend.getByRole('dialog', { name: 'Your room is ready' });
  await expect(sheet.getByRole('tab', { name: 'Send the link' })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await sheet.getByRole('tab', { name: 'Your friends' }).click();
  const friendsTab = sheet.getByRole('tabpanel', { name: 'Your friends' });
  const miaRow = friendsTab.getByRole('listitem').filter({ hasText: mia });
  await miaRow.getByRole('button', { name: `Invite ${mia}` }).click();
  await expect(miaRow.getByText('Invited')).toBeVisible();
  await expect(friendsTab.getByText(leo, { exact: true })).toHaveCount(0);
  expect((await new AxeBuilder({ page: friend }).include('dialog').analyze()).violations).toEqual(
    [],
  );
  const code = /\/r\/([a-hjkmnp-z2-9]{8})/.exec(friend.url())?.[1] ?? '';

  const invites = page.getByRole('list', { name: 'Room invites' });
  const card = invites.getByRole('listitem').filter({
    hasText: `${leo} invited you to play Golf Orbit`,
  });
  await expect(card).toBeVisible({ timeout: 15_000 });
  await expect(
    page.getByRole('status').filter({ hasText: `${leo} invited you to play Golf Orbit` }),
  ).toBeAttached();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

  await card.getByRole('link', { name: /^Join/ }).click();
  await expect(page).toHaveURL((url) => url.href.endsWith(`/r/${code}`));
  if ((page.viewportSize()?.width ?? 0) < 1024) {
    await page.getByRole('button', { name: /^(Room chat|Chat)$/ }).click();
  }
  await expect(page.getByRole('region', { name: /2 of 8 in this room/ })).toBeVisible({
    timeout: 15_000,
  });
  await expect(page.getByRole('list', { name: 'Room invites' })).toHaveCount(0);
  await page.goto('/friends');
  await expectOnlyFriend(page, leo);
  await expect(page.getByRole('list', { name: 'Room invites' })).toHaveCount(0);
});

const openLinkRows = (page: Page) =>
  page.getByRole('list', { name: 'Links waiting to be opened' }).getByRole('listitem');

test('two Accounts: once B accepts one of two open links, that link leaves A’s link card and open links without reloading, and the other stays', async ({
  page,
  request,
  browser,
}, testInfo) => {
  const [mia, leo] = [uniqueChatName('Mia'), uniqueChatName('Leo')];
  await signedIn(page, request, 'used-link-a');
  const kept = await makeFriendLink(page, mia);
  await page.getByRole('button', { name: 'Add a friend' }).click();
  await expect(openLinkRows(page)).toHaveCount(2);
  const used = await shownLink(page);
  expect(used).not.toBe(kept);

  const friend = await newPlayer(browser, testInfo);
  await signedIn(friend, request, 'used-link-b');
  await friend.goto(used);
  await friend.getByRole('button', { name: 'Accept' }).click();
  await nameInSheet(friend, leo, 'Save and accept');
  await expect(linkHeading(friend, `You and ${mia} are friends`)).toBeVisible();

  await expectOnlyFriend(page, leo);
  await expect(page.getByRole('heading', { level: 2, name: 'Your friend link' })).toHaveCount(0);
  await expect(openLinkRows(page)).toHaveCount(1);
  await expect(openLinkRows(page)).toContainText(kept);
});

async function inviteFromNewRoom(page: Page, chatName: string) {
  await page.goto('/game/golf-orbit');
  await page.getByRole('button', { name: 'Play with friends' }).click();
  const sheet = page.getByRole('dialog', { name: 'Your room is ready' });
  await sheet.getByRole('tab', { name: 'Your friends' }).click();
  const row = sheet
    .getByRole('tabpanel', { name: 'Your friends' })
    .getByRole('listitem')
    .filter({ hasText: chatName });
  await row.getByRole('button', { name: `Invite ${chatName}` }).click();
  await expect(row.getByText('Invited')).toBeVisible();
}

const inviteCard = (page: Page, chatName: string) =>
  page
    .getByRole('list', { name: 'Room invites' })
    .getByRole('listitem')
    .filter({ hasText: `${chatName} invited you to play Golf Orbit` });

test('two Accounts: A blocks B on /friends and B’s Room invite leaves at once', async ({
  page,
  request,
  browser,
}, testInfo) => {
  test.setTimeout(120_000);
  const [mia, leo] = [uniqueChatName('Mia'), uniqueChatName('Leo')];
  await signedIn(page, request, 'block-invite-a');
  const friend = await newPlayer(browser, testInfo);
  await signedIn(friend, request, 'block-invite-b');
  await befriended(page, friend, mia, leo);
  await page.goto('/friends');
  await expectOnlyFriend(page, leo);

  await inviteFromNewRoom(friend, mia);
  await expect(inviteCard(page, leo)).toBeVisible({ timeout: 15_000 });

  await friendRows(page)
    .getByRole('button', { name: `Block ${leo}` })
    .click();
  await page
    .getByRole('group', { name: `Block ${leo}` })
    .getByRole('button', { name: 'Block' })
    .click();
  await expect(page.getByRole('heading', { name: 'No friends here yet' })).toBeVisible();
  await expect(page.getByRole('list', { name: 'Room invites' })).toHaveCount(0);
});

test('two Accounts: A blocks B inside a room and B’s invite to another room leaves the room panel at once', async ({
  page,
  request,
  browser,
}, testInfo) => {
  test.setTimeout(120_000);
  const [mia, leo] = [uniqueChatName('Mia'), uniqueChatName('Leo')];
  await signedIn(page, request, 'room-block-invite-a');
  const friend = await newPlayer(browser, testInfo);
  await signedIn(friend, request, 'room-block-invite-b');
  await befriended(page, friend, mia, leo);

  await page.goto('/game/golf-orbit');
  await page.getByRole('button', { name: 'Play with friends' }).click();
  const ready = page.getByRole('dialog', { name: 'Your room is ready' });
  await ready.getByRole('button', { name: 'Start playing' }).click();
  await expect(ready).toBeHidden();
  const code = /\/r\/([a-hjkmnp-z2-9]{8})/.exec(page.url())?.[1] ?? '';
  await friend.goto(`/r/${code}`);
  await openChatOnPhones(page);
  await expect(panel(page)).toContainText('2 of 8 in this room', { timeout: 15_000 });

  const elsewhere = await friend.context().newPage();
  await blockGameHosts({ page: elsewhere });
  await useFreshClientIp(elsewhere, testInfo, '203.0.113');
  await inviteFromNewRoom(elsewhere, mia);
  await expect(inviteCard(page, leo)).toBeVisible({ timeout: 15_000 });

  await showMembers(page);
  await memberMenu(page, leo);
  await blockInRoom(page, leo);
  await expect(page.getByRole('list', { name: 'Room invites' })).toHaveCount(0);
});

test('two Accounts: B blocks A after inviting A, and the invite leaves A’s /friends without reloading', async ({
  page,
  request,
  browser,
}, testInfo) => {
  test.setTimeout(120_000);
  const [mia, leo] = [uniqueChatName('Mia'), uniqueChatName('Leo')];
  await signedIn(page, request, 'blocked-inviter-a');
  const friend = await newPlayer(browser, testInfo);
  await signedIn(friend, request, 'blocked-inviter-b');
  await befriended(page, friend, mia, leo);
  await page.goto('/friends');
  await expectOnlyFriend(page, leo);

  await inviteFromNewRoom(friend, mia);
  await expect(inviteCard(page, leo)).toBeVisible({ timeout: 15_000 });

  await friend.goto('/friends');
  await friendRows(friend)
    .getByRole('button', { name: `Block ${mia}` })
    .click();
  await friend
    .getByRole('group', { name: `Block ${mia}` })
    .getByRole('button', { name: 'Block' })
    .click();
  await expect(page.getByRole('heading', { name: 'No friends here yet' })).toBeVisible();
  await expect(page.getByRole('list', { name: 'Room invites' })).toHaveCount(0);
});

test('logging out everywhere from another device takes an open /friends to the log-in card without a reload', async ({
  page,
  request,
  browser,
}, testInfo) => {
  await signedIn(page, request, 'friend-a');
  const friend = await newPlayer(browser, testInfo);
  await signedIn(friend, request, 'friend-b');
  await befriended(page, friend, 'Mia', 'Leo');
  await page.reload();
  await expectOnlyFriend(page, 'Leo');

  const ended = await page.request.post('/v1/auth/sign-out-everywhere', {
    headers: { origin: new URL(page.url()).origin },
  });
  expect(ended.status()).toBe(204);
  await expect(page.getByRole('heading', { name: 'Log in to see your friends' })).toBeVisible();
  await expect(friendRows(page)).toHaveCount(0);
  await friend.context().close();
});

const openLinksUrl = '**/v1/me/friend-links';
const openLinks = (page: Page) =>
  page.getByRole('list', { name: 'Links waiting to be opened' }).getByRole('listitem');

test('a link list that answers after Add a friend still shows the new link', async ({
  page,
  request,
}) => {
  await signedIn(page, request, 'late-links-add');
  await makeFriendLink(page, 'Mia');
  const onConnect = await holdFirstAnswer(page, openLinksUrl, { skip: 1 });
  await page.reload();
  await onConnect.asked;

  const made = page.waitForResponse(
    (response) => response.url().endsWith('/v1/friend-links') && response.ok(),
  );
  await page.getByRole('button', { name: 'Add a friend' }).click();
  await made;
  await shownLink(page);
  await onConnect.answer();

  await expect(page.getByRole('heading', { level: 2, name: 'Your friend link' })).toBeVisible();
  await expect(openLinks(page)).toHaveCount(2);
});

test('a link list that answers after Cancel does not bring the cancelled link back', async ({
  page,
  request,
}) => {
  await signedIn(page, request, 'late-links-cancel');
  const code = (await makeFriendLink(page, 'Mia')).slice('/f/'.length);
  const onConnect = await holdFirstAnswer(page, openLinksUrl, { skip: 1 });
  await page.reload();
  await onConnect.asked;

  await page.getByRole('button', { name: `Cancel link ${code}` }).click();
  await expect(openLinks(page)).toHaveCount(0);
  await onConnect.answer();

  await expect(openLinks(page)).toHaveCount(0);
});

test('a link list that answers between making a link and hearing back lists it once', async ({
  page,
  request,
}) => {
  await signedIn(page, request, 'late-links-twice');
  await makeFriendLink(page, 'Mia');
  const releaseOnConnect = await holdFirstRequest(page, openLinksUrl, { skip: 1 });
  const listed = page.waitForResponse(
    (response) =>
      response.url().endsWith('/v1/me/friend-links') && response.request().method() === 'GET',
  );
  await page.reload();
  await listed;
  const made = await holdFirstAnswer(page, '**/v1/friend-links');
  await page.getByRole('button', { name: 'Add a friend' }).click();
  await made.asked;
  const relisted = page.waitForResponse(
    (response) =>
      response.url().endsWith('/v1/me/friend-links') && response.request().method() === 'GET',
  );
  releaseOnConnect();
  await relisted;
  await expect(openLinks(page)).toHaveCount(2);
  await made.answer();

  await shownLink(page);
  await expect(openLinks(page)).toHaveCount(2);
});

test('a Friends list that answers after Remove does not bring the removed Friend back', async ({
  page,
  request,
  browser,
}, testInfo) => {
  await signedIn(page, request, 'late-friends-a');
  const friend = await newPlayer(browser, testInfo);
  await signedIn(friend, request, 'late-friends-b');
  await befriended(page, friend, 'Mia', 'Leo');
  const onConnect = await holdFirstAnswer(page, '**/v1/me/friends', { skip: 1 });
  await page.goto('/friends');
  await expectOnlyFriend(page, 'Leo');
  await onConnect.asked;

  await friendRows(page).getByRole('button', { name: 'Remove Leo' }).click();
  await page
    .getByRole('group', { name: 'Remove Leo' })
    .getByRole('button', { name: 'Remove' })
    .click();
  await expect(page.getByRole('heading', { name: 'No friends here yet' })).toBeVisible();
  await onConnect.answer();

  await expect(page.getByRole('heading', { name: 'No friends here yet' })).toBeVisible();
  await expect(friendRows(page)).toHaveCount(0);
});

test('a Room invite list that answers after a live invite arrived keeps the invite', async ({
  page,
  request,
  browser,
}, testInfo) => {
  test.setTimeout(120_000);
  const [mia, leo] = [uniqueChatName('Mia'), uniqueChatName('Leo')];
  await signedIn(page, request, 'late-invites-a');
  const friend = await newPlayer(browser, testInfo);
  await signedIn(friend, request, 'late-invites-b');
  await befriended(page, friend, mia, leo);
  const onConnect = await holdFirstAnswer(page, '**/v1/me/room-invites');
  await page.goto('/friends');
  await expectOnlyFriend(page, leo);
  await onConnect.asked;

  await friend.goto('/game/golf-orbit');
  await friend.getByRole('button', { name: 'Play with friends' }).click();
  const sheet = friend.getByRole('dialog', { name: 'Your room is ready' });
  await sheet.getByRole('tab', { name: 'Your friends' }).click();
  const miaRow = sheet
    .getByRole('tabpanel', { name: 'Your friends' })
    .getByRole('listitem')
    .filter({ hasText: mia });
  await miaRow.getByRole('button', { name: `Invite ${mia}` }).click();
  await expect(miaRow.getByText('Invited')).toBeVisible();
  const card = page
    .getByRole('list', { name: 'Room invites' })
    .getByRole('listitem')
    .filter({ hasText: `${leo} invited you to play Golf Orbit` });
  await expect(card).toBeVisible({ timeout: 15_000 });
  await onConnect.answer();

  await expect(card).toBeVisible();
});
