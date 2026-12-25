import { expect, type Locator, test } from '@playwright/test';
import { blockGameHosts } from './block-game-hosts';
import {
  chatDrawer,
  cuttableRealtime,
  friendPage,
  joinAsFriend,
  leaveRoom,
  makeRoom,
  memberMenu,
  messages,
  openChatButton,
  openChatOnPhones,
  panel,
  pickChatName,
  roomTab,
  say,
  showMembers,
} from './room-steps';
import { openSignIn, signInFromHeader, uniqueEmail, useFreshClientIp } from './sign-in-steps';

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

  const refused = `see bad.com ${'b'.repeat(475)}`;
  await field.fill(refused);
  await panel(page).getByRole('button', { name: 'Send' }).click();
  await field.fill('and then we meet at the red door at five');
  await expect(field).toHaveValue(`${refused} and then we meet at the red door at five`);
  await expect(panel(page)).toContainText('28 letters too long');
  await expect(panel(page).getByRole('button', { name: 'Send' })).toBeDisabled();
});

test('a message lost on the way comes back while the next one is being typed', async ({
  page,
  request,
}) => {
  test.setTimeout(60_000);
  await makeRoom(page, request);
  await pickChatName(page, 'Mia');
  const field = panel(page).getByLabel('Message your friends');
  await page.route('**/v1/rooms/*/messages', async (route) => {
    if (route.request().method() !== 'POST') return route.continue();
    await new Promise((done) => setTimeout(done, 700));
    await route.abort('connectionreset');
  });
  for (const attempt of [1, 2, 3, 4]) {
    await field.fill(`lost ${attempt}`);
    await panel(page).getByRole('button', { name: 'Send' }).click();
    await field.pressSequentially(' then more words', { delay: 60 });
    await expect(panel(page)).toContainText("Couldn't send that");
    await expect(field).toHaveValue(new RegExp(`^lost ${attempt} `));
    await expect(field).toHaveValue(/then more words$/);
  }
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

test('a member who loses the connection is told at once, on either tab', async ({
  page,
  request,
  context,
}) => {
  await makeRoom(page, request);
  await pickChatName(page, 'Mia');
  await expect(panel(page)).toBeVisible();
  const line = panel(page).getByRole('status').filter({ hasText: "You're offline." });
  await context.setOffline(true);
  await expect(line).toBeVisible();
  await showMembers(page);
  await expect(line).toBeVisible();
  await context.setOffline(false);
  await expect(line).toHaveCount(0);
});

test('a room that could not open opens by itself once the connection is back', async ({
  page,
  request,
  context,
}) => {
  await makeRoom(page, request);
  await pickChatName(page, 'Mia');
  await expect(panel(page)).toBeVisible();
  await page.route('**/v1/rooms/*/me', (route) => route.abort());
  await page.reload();
  await openChatOnPhones(page);
  const failed = page.getByRole('region', { name: "Couldn't open the room" });
  await expect(failed).toBeVisible();

  await context.setOffline(true);
  await page.unroute('**/v1/rooms/*/me');
  await context.setOffline(false);

  await expect(panel(page)).toBeVisible();
  await expect(failed).toHaveCount(0);
});

test('a member whose connection comes back sees who left meanwhile, also on the Friends tab', async ({
  page,
  request,
  browser,
}, testInfo) => {
  const realtime = await cuttableRealtime(page);
  const code = await makeRoom(page, request);
  await pickChatName(page, 'Mia');
  const friend = await joinAsFriend(browser, testInfo, request, code);
  await expect(panel(page)).toContainText('2 of 8 in this room');
  await showMembers(page);

  await realtime.cut();
  await expect(panel(page)).toContainText('Reconnecting…');
  await leaveRoom(friend, 'Your friends stay');
  realtime.restore();
  await expect(panel(page)).toContainText('1 of 8 in this room', { timeout: 20_000 });
  await expect(panel(page).getByText('Leo left.')).toBeVisible();
  await friend.context().close();
});

test('a member who sends while their connection is down still gets what others sent before it', async ({
  page,
  request,
  browser,
}, testInfo) => {
  const code = await makeRoom(page, request);
  await pickChatName(page, 'Mia');
  const friend = await friendPage(browser, testInfo);
  const realtime = await cuttableRealtime(friend);
  await friend.goto('/');
  await signInFromHeader(friend, request, uniqueEmail('friend'));
  await friend.goto(`/r/${code}`);
  await pickChatName(friend, 'Leo');
  await expect(panel(page)).toContainText('2 of 8 in this room');
  await expect.poll(realtime.connected).toBe(1);

  await realtime.cut();
  await expect(panel(friend)).toContainText('Reconnecting…');
  await say(page, 'sent while you were away');
  await say(friend, 'sent while reconnecting');
  realtime.restore();

  await expect(panel(friend).getByRole('status')).toBeHidden({ timeout: 20_000 });
  await expect(messages(friend)).toContainText('sent while you were away');
  await friend.context().close();
});

test('a member removed while their connection was down sees the removed state once it is back', async ({
  page,
  request,
  browser,
}, testInfo) => {
  const code = await makeRoom(page, request);
  await pickChatName(page, 'Mia');
  const friend = await friendPage(browser, testInfo);
  const realtime = await cuttableRealtime(friend);
  await friend.goto('/');
  await signInFromHeader(friend, request, uniqueEmail('friend'));
  await friend.goto(`/r/${code}`);
  await pickChatName(friend, 'Leo');
  await expect(panel(page)).toContainText('2 of 8 in this room');
  await expect.poll(realtime.connected).toBe(1);

  await realtime.cut();
  await expect(panel(friend)).toContainText('Reconnecting…');
  await showMembers(page);
  const leo = panel(page).getByRole('listitem').filter({ hasText: /^Leo/ });
  await leo.getByRole('button', { name: 'Remove' }).click();
  await leo
    .getByRole('group', { name: 'Remove Leo' })
    .getByRole('button', { name: 'Remove Leo' })
    .click();
  await expect(panel(page)).toContainText('1 of 8 in this room');
  realtime.restore();

  await expect(friend.getByRole('region', { name: 'You were removed from this room' })).toBeVisible(
    { timeout: 20_000 },
  );
  await friend.context().close();
});

test('a member who left from another tab while this one was offline sees that they left', async ({
  page,
  request,
}) => {
  const realtime = await cuttableRealtime(page);
  const code = await makeRoom(page, request);
  await pickChatName(page, 'Mia');
  const other = await page.context().newPage();
  await blockGameHosts({ page: other });
  await other.goto(`/r/${code}`);
  await openChatOnPhones(other);
  await expect(panel(other)).toContainText('1 of 8 in this room');

  await realtime.cut();
  await expect(panel(page)).toContainText('Reconnecting…');
  await leaveRoom(other, 'so it closes for good');
  realtime.restore();

  await expect(page.getByRole('region', { name: /^You left this room/ })).toBeVisible({
    timeout: 20_000,
  });
});

test('a realtime ticket that fails once while the room opens is asked for again', async ({
  page,
  request,
}) => {
  let refused = 0;
  await page.route('**/v1/rooms/*/ticket', (route) =>
    refused++ === 0 ? route.fulfill({ status: 503 }) : route.fallback(),
  );
  const code = await makeRoom(page, request);
  await pickChatName(page, 'Mia');
  await expect.poll(() => refused).toBeGreaterThan(1);
  await expect(panel(page).getByRole('status')).toBeHidden({ timeout: 20_000 });

  const response = await page.request.post(`/v1/rooms/${code}/messages`, {
    data: { body: 'from elsewhere' },
    headers: { origin: new URL(page.url()).origin },
  });
  expect(response.status()).toBe(201);
  await expect(messages(page)).toContainText('from elsewhere');
});

test('a new chat name reaches the Friends tab of the others at once', async ({
  page,
  request,
  browser,
}, testInfo) => {
  const code = await makeRoom(page, request);
  await pickChatName(page, 'Mia');
  const friend = await joinAsFriend(browser, testInfo, request, code);
  await showMembers(page);
  const members = panel(page).getByRole('list', { name: 'Members' });
  await expect(members).toContainText('Leo');

  await showMembers(friend);
  await panel(friend).getByRole('button', { name: 'Change name' }).click();
  await panel(friend).getByLabel('Chat name', { exact: true }).fill('Robby');
  await panel(friend).getByRole('button', { name: 'Save name' }).click();
  await expect(panel(friend).getByRole('list', { name: 'Members' })).toContainText('Robby');
  await expect(members).toContainText('Robby');
  await showMembers(friend, false);
  await say(friend, 'new name, same me');
  await expect(members).toContainText('Robby');
  await expect(members).not.toContainText('Leo');
  await friend.context().close();
});

test('Invite friends in a closed room offers a new room, not the dead link', async ({
  page,
  request,
}) => {
  const code = await makeRoom(page, request);
  await pickChatName(page, 'Mia');
  await leaveRoom(page, 'You are the last one here');
  await page.goto(`/r/${code}`);
  await expect(page.getByText('This room has closed').first()).toBeVisible();
  await page.getByRole('button', { name: 'Invite friends' }).click();
  const sheet = page.getByRole('dialog', { name: 'This room has closed' });
  await expect(sheet.getByRole('button', { name: 'Start a new room' })).toBeVisible();
  await expect(sheet.getByText(`/r/${code}`)).toHaveCount(0);
});

const spilling = (within: Locator) =>
  within.evaluate((box) => {
    const edge = box.getBoundingClientRect().right;
    return [...box.querySelectorAll<HTMLElement>('button, p, li')]
      .filter((part) => part.offsetParent !== null && !part.classList.contains('sr-only'))
      .filter(
        (part) =>
          part.getBoundingClientRect().right > edge + 1 || part.scrollWidth > part.clientWidth + 1,
      )
      .map((part) => part.textContent);
  });

test('a friend with the widest name can be invited, removed and blocked on a narrow screen', async ({
  page,
  request,
}) => {
  const friendId = crypto.randomUUID();
  await page.route('**/v1/me/friends', (route) =>
    route.fulfill({
      json: {
        data: {
          friends: [
            {
              friendId,
              chatName: 'W'.repeat(20),
              presence: { state: 'none', until: null, gameTitle: null },
            },
          ],
        },
      },
    }),
  );
  await makeRoom(page, request);
  await pickChatName(page, 'Mia');
  await page.setViewportSize({ width: 320, height: 700 });
  await page.evaluate(() => (window.location.hash = 'invite'));
  await page.getByRole('tab', { name: 'Your friends' }).click();
  await expect(page.getByRole('button', { name: /^Invite W/ })).toBeInViewport({ ratio: 1 });

  await page.goto('/friends');
  for (const ask of [/^Remove/, /^Block/]) {
    await page.getByRole('main').getByRole('button', { name: ask }).first().click();
    await expect(page.getByRole('group', { name: ask })).toBeVisible();
    expect(await spilling(page.getByRole('main'))).toEqual([]);
    await page.getByRole('button', { name: 'Cancel' }).click();
  }
});

test('turning a tablet keeps the half-typed message and the live connection', async ({
  page,
  request,
}) => {
  await page.setViewportSize({ width: 1180, height: 820 });
  await makeRoom(page, request);
  await pickChatName(page, 'Mia');
  const field = panel(page).getByLabel('Message your friends');
  await field.fill('half typed');
  let tickets = 0;
  page.on('request', (sent) => {
    if (sent.url().endsWith('/ticket')) tickets += 1;
  });
  await page.setViewportSize({ width: 820, height: 1180 });
  await openChatOnPhones(page);
  await expect(field).toHaveValue('half typed');
  await page.setViewportSize({ width: 1180, height: 820 });
  await expect(field).toHaveValue('half typed');
  expect(tickets).toBe(0);
});

test('the longest chat name stays inside a 320 px screen, in the list and in its questions', async ({
  page,
  request,
  browser,
}, testInfo) => {
  const wide = 'W'.repeat(20);
  const code = await makeRoom(page, request);
  await pickChatName(page, 'Mia');
  const friend = await joinAsFriend(browser, testInfo, request, code, wide);
  await page.setViewportSize({ width: 320, height: 700 });
  await showMembers(page);
  await memberMenu(page, wide);
  await panel(page).getByRole('button', { name: 'Remove' }).first().click();
  expect(await spilling(panel(page))).toEqual([]);
  await friend.context().close();
});

test('logging out everywhere ends an open room on the other device, which then asks to log in', async ({
  page,
  request,
  browser,
}, testInfo) => {
  const code = await makeRoom(page, request);
  await pickChatName(page, 'Mia');
  const friend = await joinAsFriend(browser, testInfo, request, code);
  await say(page, 'before the log out');
  await expect(messages(friend)).toContainText('before the log out');

  const ended = await friend.request.post('/v1/auth/sign-out-everywhere', {
    headers: { origin: new URL(friend.url()).origin },
  });
  expect(ended.status()).toBe(204);
  await expect(
    friend.getByRole('region', { name: 'Log in to chat with your friends' }),
  ).toBeVisible();
  await say(page, 'only for members');
  await expect(friend.getByText('only for members')).toHaveCount(0);
  await friend.context().close();
});

test('a guest who opens the link of a closed room is told that it has closed', async ({
  page,
  request,
  browser,
}, testInfo) => {
  const code = await makeRoom(page, request);
  await pickChatName(page, 'Mia');
  await leaveRoom(page, 'You are the last one here');
  const guest = await friendPage(browser, testInfo);
  await guest.goto(`/r/${code}`);
  await expect(guest.getByText('This room has closed').first()).toBeVisible();
  await openChatOnPhones(guest);
  const card = guest.getByRole('region', { name: 'This room has closed' });
  await expect(card.getByRole('button', { name: 'Start a new room' })).toBeVisible();
  await guest.context().close();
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

  test('the chat sits beside the Game on the smallest sideways phones too', async ({
    page,
    request,
  }) => {
    await makeRoom(page, request);
    await pickChatName(page, 'Mia');
    await chatDrawer(page).getByRole('button', { name: 'Close room chat' }).tap();
    for (const width of [568, 480]) {
      await page.setViewportSize({ width, height: 320 });
      await openChatButton(page).tap();
      await expect.poll(async () => (await chatDrawer(page).boundingBox())?.x).toBeGreaterThan(200);
      await chatDrawer(page).getByRole('button', { name: 'Close room chat' }).tap();
    }
    await openChatButton(page).tap();
    await expect(panel(page).getByLabel('Message your friends')).toBeInViewport({ ratio: 1 });
  });

  test('with the page scrolled past the Game, nothing lies on the message box', async ({
    page,
    request,
  }) => {
    await makeRoom(page, request);
    await pickChatName(page, 'Mia');
    await chatDrawer(page).getByRole('button', { name: 'Close room chat' }).tap();
    for (const size of [
      { width: 390, height: 840 },
      { width: 844, height: 390 },
    ]) {
      await page.setViewportSize(size);
      await openChatButton(page).evaluate((button) => button.scrollIntoView({ block: 'start' }));
      await expect(page.getByRole('button', { name: 'Back to game' })).toBeVisible();
      await openChatButton(page).tap();
      await chatDrawer(page).evaluate((sheet) =>
        Promise.all(sheet.getAnimations({ subtree: true }).map((slide) => slide.finished)),
      );
      const field = panel(page).getByLabel('Message your friends');
      const box = await field.boundingBox();
      if (!box) throw new Error('no message box');
      for (const share of [0.1, 0.5, 0.9]) {
        await field.evaluate((input) => input.blur());
        await page.touchscreen.tap(box.x + box.width * share, box.y + box.height / 2);
        await expect(field, `${share} across at ${size.width} px`).toBeFocused();
      }
      await chatDrawer(page).getByRole('button', { name: 'Close room chat' }).tap();
    }
  });

  test('the chat bar says when the live connection is gone too', async ({ page, request }) => {
    const realtime = await cuttableRealtime(page);
    await makeRoom(page, request);
    await pickChatName(page, 'Mia');
    await chatDrawer(page).getByRole('button', { name: 'Close room chat' }).tap();
    await expect.poll(realtime.connected).toBeGreaterThan(0);
    await realtime.cut();
    await expect(openChatButton(page)).toContainText('Reconnecting…');
    realtime.restore();
    await expect(openChatButton(page)).toContainText('Tap to open', { timeout: 20_000 });
  });

  test('closing the chat leaves the page where it was, also after it moved behind the chat', async ({
    page,
    request,
  }) => {
    await makeRoom(page, request);
    await pickChatName(page, 'Mia');
    await chatDrawer(page).getByRole('button', { name: 'Close room chat' }).tap();
    await openChatButton(page).evaluate((button) => button.scrollIntoView({ block: 'start' }));
    await openChatButton(page).tap();
    await page.evaluate(() => scrollBy(0, 600));
    const moved = await page.evaluate(() => scrollY);
    await chatDrawer(page).getByRole('button', { name: 'Close room chat' }).tap();
    await expect(chatDrawer(page)).toBeHidden();
    expect(await page.evaluate(() => scrollY)).toBe(moved);
  });

  test('the chat bar says when the phone is offline', async ({ page, request, context }) => {
    await makeRoom(page, request);
    const live = page
      .waitForEvent('websocket', (socket) => socket.url().includes(':3008/'))
      .then((socket) =>
        socket.waitForEvent('framereceived', (frame) => String(frame.payload).startsWith('40')),
      );
    await pickChatName(page, 'Mia');
    await expect(panel(page)).toContainText('1 of 8 in this room');
    await live;
    await chatDrawer(page).getByRole('button', { name: 'Close room chat' }).tap();
    await context.setOffline(true);
    await expect(openChatButton(page)).toContainText("You're offline");
    await context.setOffline(false);
    await expect(openChatButton(page)).toContainText('Tap to open');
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

  test('the header of a Game stays on one line on common phones', async ({ page }) => {
    for (const width of [320, 344, 360, 375, 390]) {
      await page.setViewportSize({ width, height: 800 });
      await page.goto('/game/golf-orbit');
      const height = (await page.locator('main header').first().boundingBox())?.height ?? Infinity;
      expect(height, `at ${width} px`).toBeLessThan(80);
    }
  });
});
