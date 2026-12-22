import AxeBuilder from '@axe-core/playwright';
import { type Browser, expect, type Page, test, type TestInfo } from '@playwright/test';
import { adminAnalyticsMarker } from '../components/admin/analytics/admin-analytics-marker';
import { friendsMarker } from '../components/friends/friends-marker';
import { roomPanelMarker } from '../components/rooms/room-panel-marker';
import { voiceMarker } from '../components/rooms/voice/voice-marker';
import { reportViewMarker } from '../components/rooms/report-view-marker';
import { signInAsAdmin } from './admin-steps';
import { blockGameHosts } from './block-game-hosts';
import {
  blockInRoom,
  chatDrawer,
  controlsTab,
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
  roomUrl,
  roomUrlWithInvite,
  say,
  showFullscreenControls,
  showMembers,
} from './room-steps';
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

test('two Accounts: one makes a room, the other joins from the link, and both see both names with the owner marked', async ({
  page,
  request,
  browser,
}, testInfo) => {
  const code = await makeRoom(page, request);
  await pickChatName(page, 'Mia');
  await showMembers(page);
  await expect(panel(page).getByRole('listitem')).toHaveText([/^Mia\s*You\s*Owner\s*Change name$/]);
  await expect(panel(page)).toContainText('1 of 8 in this room');

  const friend = await friendPage(browser, testInfo);
  await friend.goto('/');
  await signInFromHeader(friend, request, uniqueEmail('friend'));
  await friend.goto(`/r/${code.toUpperCase()}`);
  await expect(friend.getByRole('heading', { level: 1 })).toHaveText('Golf Orbit');
  await pickChatName(friend, 'Leo');

  await showMembers(friend);
  await expect(panel(friend).getByRole('listitem')).toHaveText([
    /^Mia\s*Owner\s*Mute\s*Mia: hide messages and voice$/,
    /^Leo\s*You\s*Change name$/,
  ]);
  await expect(roomTab(friend, 'Friends')).toHaveAccessibleName('Friends 2');
  await memberMenu(friend, 'Mia');
  await expect(panel(friend).getByRole('button', { name: 'Report Mia' })).toBeVisible();
  await expect(panel(friend).getByRole('button', { name: 'Block Mia' })).toBeVisible();
  await expect(panel(friend)).toContainText(
    'Block hides Mia’s messages from you and yours from Mia, in every room. Mia isn’t told.',
  );
  await expect(panel(friend)).toContainText('2 of 8 in this room');
  await page.reload();
  await showMembers(page);
  await expect(panel(page).getByRole('listitem')).toHaveText([
    /^Mia\s*You\s*Owner\s*Change name$/,
    /^Leo\s*Mute\s*Leo: hide messages and voice\s*Remove$/,
  ]);

  await friend.goto(`/r/${code}`);
  await showMembers(friend);
  await expect(panel(friend).getByRole('listitem')).toHaveCount(2);
  await friend.context().close();
});

test('two Accounts chat live, and a message sent while the socket was cut appears once it is back', async ({
  page,
  request,
  browser,
}, testInfo) => {
  const code = await makeRoom(page, request);
  await pickChatName(page, 'Mia');
  await expect(messages(page)).toContainText('No messages yet');
  const friend = await friendPage(browser, testInfo);
  const realtime = await cuttableRealtime(friend);
  await friend.goto('/');
  await signInFromHeader(friend, request, uniqueEmail('friend'));
  await friend.goto(`/r/${code}`);
  await pickChatName(friend, 'Leo');

  await showMembers(page);
  await expect(panel(page).getByRole('list', { name: 'Members' })).toContainText('Leo');
  await showMembers(page, false);
  await say(page, 'hi Leo');
  await expect(messages(friend)).toContainText(/Mia\s*hi Leo/);
  await say(friend, 'hi Mia');
  await expect(messages(page)).toContainText(/Leo\s*hi Mia/);

  await realtime.cut();
  await expect(panel(friend).getByRole('status')).toHaveText('Reconnecting…');
  await say(page, 'sent while you were away');
  await expect(messages(friend)).not.toContainText('sent while you were away');
  realtime.restore();

  await expect(messages(friend)).toContainText('sent while you were away');
  await expect(panel(friend).getByRole('status')).toBeHidden();
  await say(page, 'and live again');
  await expect(messages(friend)).toContainText('and live again');
  await friend.reload();
  await openChatOnPhones(friend);
  await expect(
    messages(friend).getByText(/^(hi Leo|hi Mia|sent while you were away|and live again)$/),
  ).toHaveCount(4);
  await friend.context().close();
});

test('a refused link shows its reason and keeps the text, and sending too fast says slow down', async ({
  page,
  request,
}) => {
  await makeRoom(page, request);
  await pickChatName(page, 'Mia');
  const field = panel(page).getByLabel('Message your friends');
  const sendButton = panel(page).getByRole('button', { name: 'Send' });

  await field.fill('come play at www.blockblast.io');
  await sendButton.click();

  await expect(panel(page).getByRole('alert')).toHaveText(
    "Not sent: links can't be shared in rooms. Take the link out and send again.",
  );
  await expect(field).toHaveValue('come play at www.blockblast.io');
  await expect(messages(page)).toContainText('No messages yet');

  await say(page, 'what the fuck');
  await expect(messages(page)).toContainText('what the ****');
  for (const text of ['three', 'four', 'five']) await say(page, text);
  await field.fill('six');
  await sendButton.click();
  await expect(panel(page).getByRole('status')).toHaveText(
    'Slow down a little. You can send again in a few seconds.',
  );
  await expect(field).toHaveValue('six');
  await expect(sendButton).toBeDisabled();
});

async function roomWithFriend(
  page: Page,
  browser: Browser,
  testInfo: TestInfo,
  request: Parameters<typeof signInFromHeader>[1],
) {
  const code = await makeRoom(page, request);
  await pickChatName(page, 'Mia');
  const friend = await friendPage(browser, testInfo);
  await friend.goto('/');
  await signInFromHeader(friend, request, uniqueEmail('friend'));
  await friend.goto(`/r/${code}`);
  await pickChatName(friend, 'Leo');
  await expect(panel(page)).toContainText('2 of 8 in this room');
  return { code, friend };
}

const removedCard = (page: Page) =>
  page.getByRole('region', { name: 'You were removed from this room' });

const chatAccessCard = (page: Page, title: string) => page.getByRole('region', { name: title });

async function expectAccessibleCard(page: Page, card: ReturnType<Page['getByRole']>) {
  const violations = await new AxeBuilder({ page })
    .include('section[aria-labelledby="room-panel-title"]')
    .analyze();
  expect(violations.violations.map(({ id }) => id)).toEqual([]);
  const contact = card.getByRole('link', { name: 'Contact us' });
  await contact.focus();
  await expect(contact).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/contact$/);
  await page.goBack();
  await openChatOnPhones(page);
  await expect(card).toBeVisible();
}

test('the owner removes the friend, whose panel shows the removed state at once and whose messages stop reaching the room', async ({
  page,
  request,
  browser,
}, testInfo) => {
  const { code, friend } = await roomWithFriend(page, browser, testInfo, request);
  await say(friend, 'before the remove');
  await expect(messages(page)).toContainText('before the remove');

  await showMembers(page);
  const leo = panel(page).getByRole('listitem').filter({ hasText: /^Leo/ });
  await leo.getByRole('button', { name: 'Remove' }).click();
  const confirm = leo.getByRole('group', { name: 'Remove Leo' });
  await expect(confirm).toContainText("They can't come back through this link.");
  await confirm.getByRole('button', { name: 'Remove Leo' }).click();

  await expect(removedCard(friend)).toBeVisible();
  await expect(friend.getByLabel('Message your friends')).toHaveCount(0);
  await expect(panel(page)).toContainText('1 of 8 in this room');
  await expect(panel(page).getByRole('listitem')).toHaveText([/^Mia\s*You\s*Owner\s*Change name$/]);
  const sent = await friend.request.post(`/v1/rooms/${code}/messages`, {
    data: { body: 'let me back in' },
    headers: { origin: new URL(friend.url()).origin },
  });
  expect(sent.status()).toBe(403);
  await showMembers(page, false);
  await expect(messages(page)).not.toContainText('let me back in');

  await friend.reload();
  await openChatOnPhones(friend);
  await expect(removedCard(friend)).toBeVisible();
  await expect(removedCard(friend).getByRole('button', { name: 'Start a new room' })).toBeVisible();
  await friend.context().close();
});

test('when the owner deletes their Account, the friend sees them leave and becomes owner without a reload', async ({
  page,
  request,
  browser,
}, testInfo) => {
  const { friend } = await roomWithFriend(page, browser, testInfo, request);
  await say(page, 'deleting myself');
  await expect(messages(friend)).toContainText('deleting myself');
  await showMembers(friend);
  await expect(panel(friend).getByRole('listitem')).toHaveCount(2);

  await page.goto('/account');
  await page.getByRole('button', { name: 'Delete my account' }).click();
  const confirm = page.getByRole('group', { name: 'Delete your account?' });
  await expect(
    confirm.getByText('Your Friends, chat name, chat messages and blocks'),
  ).toBeVisible();
  await confirm.getByRole('button', { name: 'Delete my account' }).click();
  await expect(page.getByRole('heading', { name: 'Your account is deleted' })).toBeVisible();

  await expect(panel(friend).getByRole('listitem')).toHaveText([
    /^Leo\s*You\s*Owner\s*Change name$/,
  ]);
  await expect(panel(friend)).toContainText('1 of 8 in this room');
  await showMembers(friend, false);
  await expect(messages(friend)).not.toContainText('deleting myself');
  await friend.reload();
  await showMembers(friend, false);
  await expect(messages(friend)).not.toContainText('deleting myself');
  await friend.context().close();
});

test("mute hides a member's messages for me after a reload, and unmute shows them again", async ({
  page,
  request,
  browser,
}, testInfo) => {
  const { friend } = await roomWithFriend(page, browser, testInfo, request);
  await say(friend, 'hello from Leo');
  await expect(messages(page)).toContainText('hello from Leo');

  await showMembers(page);
  const mute = panel(page).getByRole('button', { name: 'Mute Leo' });
  await mute.click();
  await expect(panel(page).getByRole('button', { name: 'Muted Leo' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await showMembers(page, false);
  await expect(messages(page)).not.toContainText('hello from Leo');
  await say(page, 'Mia still talks');
  await expect(messages(friend)).toContainText('hello from Leo');

  await page.reload();
  await openChatOnPhones(page);
  await expect(messages(page)).toContainText('Mia still talks');
  await expect(messages(page)).not.toContainText('hello from Leo');
  expect(await page.evaluate(() => localStorage.getItem('room-mutes'))).toContain('"memberId"');

  await showMembers(page);
  await panel(page).getByRole('button', { name: 'Muted Leo' }).click();
  await showMembers(page, false);
  await expect(messages(page)).toContainText('hello from Leo');
  await friend.context().close();
});

test('the last one out closes the room, and its link still plays the Game and offers a new room', async ({
  page,
  request,
}) => {
  const code = await makeRoom(page, request);
  await pickChatName(page, 'Mia');

  await leaveRoom(page, 'You are the last one here, so it closes for good.');
  const left = page.getByRole('region', { name: 'You left this room' });
  await expect(left).toContainText('the room has closed');
  await expect(left.getByRole('button', { name: 'Join again' })).toHaveCount(0);
  await expect(left.getByRole('button', { name: 'Start a new room' })).toBeVisible();

  await page.goto(`/r/${code}`);
  await openChatOnPhones(page);
  const closed = page.getByRole('region', { name: 'This room has closed' });
  await expect(closed).toContainText('the game still plays here');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Golf Orbit');
  await expect(page.getByRole('button', { name: /^Play/ }).first()).toBeVisible();

  await closed.getByRole('button', { name: 'Start a new room' }).click();
  await expect(page).toHaveURL(roomUrlWithInvite);
  expect(page.url()).not.toContain(code);
  await expect(page.getByRole('dialog', { name: 'Your room is ready' })).toBeVisible();
});

test('the owner leaves: the next member becomes the owner, and the one who left can join again or keep playing alone', async ({
  page,
  request,
  browser,
}, testInfo) => {
  const code = await makeRoom(page, request);
  await pickChatName(page, 'Mia');
  const friend = await joinAsFriend(browser, testInfo, request, code);
  await expect(panel(page)).toContainText('2 of 8 in this room');

  await leaveRoom(page, 'Leo becomes the owner.');
  await showMembers(friend);
  await expect(panel(friend).getByRole('list', { name: 'Members' })).toContainText(/Leo.*Owner/);

  const left = page.getByRole('region', { name: 'You left this room' });
  await left.getByRole('button', { name: 'Join again' }).click();
  await expect(panel(page)).toContainText('2 of 8 in this room');
  await leaveRoom(page, 'Your friends stay');
  await left.getByRole('link', { name: 'Keep playing on your own' }).click();
  await expect(page).toHaveURL('/game/golf-orbit');
  await friend.context().close();
});

test('the room page HTML holds no chat name, email or member, is noindex and points at the Game page', async ({
  page,
  request,
}) => {
  const code = await makeRoom(page, request);
  await pickChatName(page, 'Zelda');
  await expect(panel(page)).toContainText('Zelda');

  const response = await page.request.get(`/r/${code}`);
  const html = await response.text();

  expect(response.status()).toBe(200);
  expect(html).not.toContain('Zelda');
  expect(html).not.toContain('@example.com');
  expect(html).not.toContain('memberId');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
    'href',
    /\/game\/golf-orbit$/,
  );
});

test('a Guest who taps Play with friends signs in and lands in a new room with its invite', async ({
  page,
  request,
}) => {
  await page.goto('/game/golf-orbit');
  await page.getByRole('button', { name: 'Play with friends' }).click();

  const sheet = page.getByRole('dialog');
  await sheet.getByLabel('Year', { exact: true }).selectOption('1990');
  await sheet.getByRole('button', { name: 'Next' }).click();
  await expect(sheet.getByRole('heading', { name: 'Log in to play with friends' })).toBeVisible();
  await signInByEmailLink(page, request, sheet, uniqueEmail('guest-owner'), roomUrlWithInvite);

  await expect(page.getByRole('dialog', { name: 'Your room is ready' })).toBeVisible();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Golf Orbit');
});

test('a Guest on a room link plays the Game and sees the sign-in panel', async ({
  page,
  request,
}) => {
  const code = await makeRoom(page, request);
  await page.getByRole('button', { name: 'Invite friends' }).click();
  await expect(page.getByRole('dialog', { name: 'Invite friends' })).toBeVisible();
  await page.context().clearCookies();
  await page.evaluate(() => localStorage.clear());

  await page.goto(`/r/${code}`);

  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Golf Orbit');
  await expect(page.getByRole('button', { name: /^Play/ }).first()).toBeVisible();
  await openChatOnPhones(page);
  const guest = page.getByRole('region', { name: 'Log in to chat with your friends' });
  await expect(guest).toContainText('The game works without an account');
  await guest.getByRole('button', { name: 'Log in' }).click();
  await expect(
    page.getByRole('dialog').and(page.locator('[aria-labelledby="sign-in-title"]')),
  ).toBeVisible();
});

test('an unknown room code shows the Game not-found page with a 404 status', async ({ page }) => {
  const response = await page.goto('/r/zzzz2345');

  expect(response?.status()).toBe(404);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('No room here');
});

async function firstLoadScripts(page: Page, path: string): Promise<string[]> {
  const bodies: Promise<string>[] = [];
  const collect = (response: {
    request(): { resourceType(): string };
    text(): Promise<string>;
  }) => {
    if (response.request().resourceType() === 'script') bodies.push(response.text());
  };
  page.on('response', collect);
  await page.goto(path, { waitUntil: 'load' });
  page.off('response', collect);
  return Promise.all(bodies);
}

for (const path of ['/', '/game/golf-orbit']) {
  test(`${path} loads no room chat, voice, friends or admin analytics code and opens no WebSocket`, async ({
    page,
  }) => {
    const sockets: string[] = [];
    page.on('websocket', (socket) => sockets.push(socket.url()));

    const scripts = await firstLoadScripts(page, path);

    expect(scripts.length).toBeGreaterThan(0);
    for (const script of scripts) {
      expect(script).not.toContain(roomPanelMarker);
      expect(script).not.toContain(voiceMarker);
      expect(script).not.toContain(reportViewMarker);
      expect(script).not.toContain(friendsMarker);
      expect(script).not.toContain(adminAnalyticsMarker);
      expect(script).not.toContain('engine.io');
    }
    expect(sockets).toEqual([]);
  });
}

test('the room page loads the room panel, the report view and the Socket.IO client, so the checks above can see them', async ({
  page,
  request,
}) => {
  const code = await makeRoom(page, request);
  await pickChatName(page, 'Ada');
  const loaded = (marker: string) =>
    page.waitForResponse(
      async (response) =>
        response.request().resourceType() === 'script' && (await response.text()).includes(marker),
    );
  const sockets: string[] = [];
  page.on('websocket', (socket) => sockets.push(socket.url()));
  const panelLoaded = loaded(roomPanelMarker);
  const reportViewLoaded = loaded(reportViewMarker);
  const socketClientLoaded = loaded('engine.io');

  await page.goto(`/r/${code}`);

  await Promise.all([panelLoaded, reportViewLoaded, socketClientLoaded]);
  await expect.poll(() => sockets).toEqual([expect.stringMatching(/^ws:\/\/localhost:3008\//)]);
});

test.describe('at 390 px', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('the chat drawer opens under the Game, closes, and counts messages from another Account only while closed', async ({
    page,
    request,
    browser,
  }, testInfo) => {
    const code = await makeRoom(page, request);
    await pickChatName(page, 'Mia');
    const gameBottom = await page
      .getByTitle('Play Golf Orbit')
      .boundingBox()
      .then((box) => (box ? box.y + box.height : Number.NaN));
    const drawerTop = await chatDrawer(page)
      .boundingBox()
      .then((box) => box?.y ?? Number.NaN);
    expect(drawerTop).toBeGreaterThanOrEqual(gameBottom - 1);

    await chatDrawer(page).getByRole('button', { name: 'Close room chat' }).click();
    await expect(chatDrawer(page)).toBeHidden();
    await expect(openChatButton(page)).toHaveAccessibleName('Room chat');

    const friend = await joinAsFriend(browser, testInfo, request, code);
    await say(friend, 'one');
    await say(friend, 'try the left ramp');

    await expect(openChatButton(page)).toHaveAccessibleName('Room chat');
    await expect(openChatButton(page)).toHaveAccessibleDescription('2 new messages');
    await expect(openChatButton(page)).toContainText('Leo: try the left ramp');
    await openChatButton(page).click();
    await expect(messages(page)).toContainText(/Leo\s*try the left ramp/);
    await say(page, 'on my way');
    await chatDrawer(page).getByRole('button', { name: 'Close room chat' }).click();
    await expect(openChatButton(page)).toHaveAccessibleDescription('');
    await expect(openChatButton(page)).toContainText('Tap to open');
    await friend.context().close();
  });

  test('messages from a muted member neither count on the dock nor get announced', async ({
    page,
    request,
    browser,
  }, testInfo) => {
    const code = await makeRoom(page, request);
    await pickChatName(page, 'Mia');
    const friend = await joinAsFriend(browser, testInfo, request, code);
    await showMembers(page);
    await panel(page).getByRole('button', { name: 'Mute Leo' }).click();
    await expect(panel(page).getByRole('button', { name: 'Muted Leo' })).toBeVisible();
    await chatDrawer(page).getByRole('button', { name: 'Close room chat' }).click();

    await say(friend, 'you cannot hear me');
    await expect(messages(friend)).toContainText('you cannot hear me');
    await page.waitForTimeout(3000);
    await expect(openChatButton(page)).toHaveAccessibleDescription('');
    await expect(openChatButton(page)).toContainText('Tap to open');
    await expect(page.locator('[aria-live="polite"]')).not.toContainText('you cannot hear me');
    await friend.context().close();
  });

  test('keyboard only: a member opens the drawer, sends a message and closes it, with focus back on the opener', async ({
    page,
    request,
  }) => {
    await makeRoom(page, request);
    await pickChatName(page, 'Mia');
    await page.reload();
    const dock = openChatButton(page);
    await expect(dock).toBeVisible();

    let presses = 0;
    while (
      !(await dock.evaluate((element) => element === document.activeElement)) &&
      presses < 100
    ) {
      await page.keyboard.press('Tab');
      presses += 1;
    }
    await expect(dock).toBeFocused();
    await expect(dock).toHaveAttribute('aria-expanded', 'false');
    await page.keyboard.press('Enter');

    const field = chatDrawer(page).getByLabel('Message your friends');
    await expect(field).toBeFocused();
    await page.keyboard.type('typed without a mouse');
    await page.keyboard.press('Enter');
    await expect(messages(page)).toContainText('typed without a mouse');
    await expect(field).toHaveValue('');

    await page.keyboard.press('Escape');
    await expect(chatDrawer(page)).toBeHidden();
    await expect(dock).toBeFocused();
  });
});

const messageBox = (page: Page) =>
  chatDrawer(page)
    .getByLabel('Message your friends')
    .evaluate((input) => {
      const { top, bottom } = input.getBoundingClientRect();
      return { top, bottom };
    });

test.describe('on a phone', () => {
  test.skip(({ isMobile }) => !isMobile, 'touch screens only');

  test('the chat sheet leaves the Game in view and keeps the message box on screen, with the keyboard open too', async ({
    page,
    request,
  }) => {
    await makeRoom(page, request);
    await pickChatName(page, 'Mia');
    await chatDrawer(page).getByRole('button', { name: 'Close room chat' }).tap();
    await openChatButton(page).tap();

    await expect(chatDrawer(page)).toBeInViewport();
    await expect(chatDrawer(page).getByLabel('Message your friends')).not.toBeFocused();
    const width = page.viewportSize()?.width ?? 0;
    for (const height of [839, 460, 400]) {
      await page.setViewportSize({ width, height });
      await expect.poll(async () => (await messageBox(page)).bottom).toBeLessThanOrEqual(height);
      expect((await messageBox(page)).top).toBeGreaterThan(0);
      expect((await chatDrawer(page).boundingBox())?.y).toBeGreaterThan(0);
    }
  });

  test('the fullscreen controls get out of the way, and the tab with the unread count brings them back', async ({
    page,
    request,
    browser,
  }, testInfo) => {
    const code = await makeRoom(page, request);
    await pickChatName(page, 'Mia');
    const friend = await joinAsFriend(browser, testInfo, request, code);
    await chatDrawer(page).getByRole('button', { name: 'Close room chat' }).tap();
    await page
      .getByRole('button', { name: /^(Play fullscreen|Fullscreen)$/ })
      .first()
      .tap();
    const exit = page.getByRole('button', { name: 'Exit fullscreen' });
    await expect(exit).toBeInViewport();

    await expect(controlsTab(page)).toBeVisible();
    await expect(exit).not.toBeInViewport();
    await say(friend, 'still there?');
    await controlsTab(page).getByText('1').tap();
    await expect(exit).toBeInViewport();
    await expect(controlsTab(page)).toBeHidden();
    await friend.context().close();
  });

  test('the invite sheet fits the screen', async ({ page, request }) => {
    await makeRoom(page, request);
    await page.getByRole('button', { name: 'Invite friends' }).click();
    const sheet = page.getByRole('dialog');
    await expect(sheet.getByText(roomUrl)).toBeVisible();
    expect(await sheet.evaluate((box) => box.scrollWidth - box.clientWidth)).toBe(0);
  });
});

test('in fullscreen a Chat pill shows beside the exit button and opens the chat', async ({
  page,
  request,
}) => {
  await makeRoom(page, request);
  await pickChatName(page, 'Mia');
  if (await chatDrawer(page).isVisible()) await page.keyboard.press('Escape');

  await page
    .getByRole('button', { name: /^(Play fullscreen|Fullscreen)$/ })
    .first()
    .click();
  await expect(page.getByRole('button', { name: 'Exit fullscreen' })).toBeVisible();
  const pill = openChatButton(page);
  await expect(pill).toHaveCount(1);
  await showFullscreenControls(page);
  await pill.click();

  await expect(chatDrawer(page)).toBeInViewport();
  await say(page, 'hello from fullscreen');
  await expect(messages(page)).toContainText('hello from fullscreen');
  await chatDrawer(page).getByRole('button', { name: 'Close room chat' }).click();
  await expect(chatDrawer(page)).toBeHidden();
  await expect(pill).toBeFocused();
  await showFullscreenControls(page);
  await page.getByRole('button', { name: 'Exit fullscreen' }).click();
  await expect(page.getByRole('button', { name: 'Exit fullscreen' })).toBeHidden();
});

test('axe finds nothing on the room page that the Game page does not already have, with the chat closed or open', async ({
  page,
  request,
}) => {
  const violationsOn = async () =>
    (await new AxeBuilder({ page }).analyze()).violations.map(({ id }) => id);
  const code = await makeRoom(page, request);
  await pickChatName(page, 'Mia');
  await say(page, 'hello');
  await page.goto('/game/golf-orbit');
  const gamePage = new Set(await violationsOn());

  await page.goto(`/r/${code}`);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Golf Orbit');
  await expect(panel(page).or(openChatButton(page))).toBeVisible();
  expect((await violationsOn()).filter((id) => !gamePage.has(id))).toEqual([]);

  await openChatOnPhones(page);
  await expect(messages(page)).toContainText('hello');
  await page.evaluate(() =>
    Promise.all(
      document
        .getAnimations()
        .filter((animation) => animation.effect?.getComputedTiming().endTime !== Infinity)
        .map((animation) => animation.finished),
    ),
  );
  expect((await violationsOn()).filter((id) => !gamePage.has(id))).toEqual([]);

  await roomTab(page, 'Chat').focus();
  await page.keyboard.press('ArrowRight');
  await expect(roomTab(page, 'Friends')).toBeFocused();
  await expect(roomTab(page, 'Friends')).toHaveAttribute('aria-selected', 'true');
  await expect(panel(page).getByRole('tabpanel')).toContainText('Only the room owner can remove');
  expect((await violationsOn()).filter((id) => !gamePage.has(id))).toEqual([]);
});

test('a member reports a message, and an admin sees the reported Account with the message highlighted in its evidence', async ({
  page,
  request,
  browser,
}, testInfo) => {
  const rude = `Rude${Date.now().toString(36)}`;
  const code = await makeRoom(page, request);
  await pickChatName(page, 'Mia');
  const friend = await friendPage(browser, testInfo);
  await friend.goto('/');
  await signInFromHeader(friend, request, uniqueEmail('friend'));
  await friend.goto(`/r/${code}`);
  await pickChatName(friend, rude);
  await say(page, 'hi, ready to play?');
  await say(friend, 'you are so bad at this game');

  const line = messages(page).getByRole('button', { name: 'you are so bad at this game' });
  await line.click();
  await expect(line).toHaveAttribute('aria-expanded', 'true');
  await messages(page)
    .getByRole('button', { name: `Report ${rude}'s message` })
    .click();
  const report = page.getByRole('region', { name: `Report ${rude}’s message` });
  await expect(report).toContainText(`${rude} isn't told who reported`);
  await report.getByRole('button', { name: 'Mean or bullying' }).click();
  await expect(report.getByRole('status')).toHaveText('Thanks for telling us');
  await report.getByRole('button', { name: 'Back to chat' }).last().click();
  await expect(panel(page)).toBeVisible();
  await friend.context().close();

  const admin = await friendPage(browser, testInfo);
  await signInAsAdmin(admin, request);
  await admin
    .getByRole('navigation', { name: 'Admin' })
    .getByRole('link', { name: 'Chat reports' })
    .click();
  await expect(admin).toHaveURL('/admin/chat-reports');
  const row = admin.getByRole('row').filter({ hasText: rude });
  await expect(row.getByRole('list', { name: 'Open reports' })).toHaveText('1 Bullying');
  await row.getByRole('link', { name: rude }).click();

  await expect(admin.getByRole('heading', { level: 1 })).toHaveText(rude);
  const evidence = admin.getByRole('list', { name: 'Evidence, oldest first' });
  await expect(evidence.getByRole('listitem')).toHaveCount(2);
  await expect(evidence.getByRole('listitem').first()).toContainText('hi, ready to play?');
  await expect(evidence.getByRole('listitem').last()).toContainText(`Reported message: ${rude}`);
  await expect(evidence.getByRole('listitem').last()).toContainText('you are so bad at this game');
  await expect(evidence.getByRole('listitem').last()).toHaveClass(/sun-surface/);
  await admin.context().close();
});

test('three Accounts: A blocks B, so neither sees the other while C sees both, and A unblocks B from the account page', async ({
  page,
  request,
  browser,
}, testInfo) => {
  const { code, friend: leo } = await roomWithFriend(page, browser, testInfo, request);
  const ada = await friendPage(browser, testInfo);
  await ada.goto('/');
  await signInFromHeader(ada, request, uniqueEmail('third'));
  await ada.goto(`/r/${code}`);
  await pickChatName(ada, 'Ada');
  await expect(panel(page)).toContainText('3 of 8 in this room');
  await say(leo, 'leo before the block');
  await expect(messages(page)).toContainText('leo before the block');

  await showMembers(page);
  await memberMenu(page, 'Leo');
  const menuViolations = await new AxeBuilder({ page })
    .include('section[aria-labelledby="room-panel-title"]')
    .analyze();
  expect(menuViolations.violations.map(({ id }) => id)).toEqual([]);
  await blockInRoom(page, 'Leo');
  const members = panel(page).getByRole('list', { name: 'Members' });
  await expect(members.getByRole('listitem').filter({ hasText: 'Leo' })).toContainText('Blocked');
  await expect(panel(page).getByRole('button', { name: 'Unblock Leo' })).toBeVisible();
  await expect(panel(page)).toContainText("Leo's messages are hidden because you blocked Leo.");
  await showMembers(page, false);
  await expect(messages(page)).not.toContainText('leo before the block');

  await say(leo, 'leo after the block');
  await say(page, 'mia after the block');
  await expect(messages(ada)).toContainText('leo after the block');
  await expect(messages(ada)).toContainText('mia after the block');
  await say(ada, 'ada sees everyone');
  await expect(messages(page)).toContainText('ada sees everyone');
  await expect(messages(leo)).toContainText('ada sees everyone');
  await expect(messages(page)).not.toContainText('leo after the block');
  await expect(messages(leo)).not.toContainText('mia after the block');
  await showMembers(leo);
  await expect(panel(leo).getByRole('list', { name: 'Members' })).not.toContainText('Blocked');
  await showMembers(leo, false);
  await page.reload();
  await openChatOnPhones(page);
  await expect(messages(page)).toContainText('ada sees everyone');
  await expect(messages(page)).not.toContainText(/leo (before|after) the block/);

  await page.goto('/account');
  const blockedRow = page.getByRole('button', { name: /^Blocked players/ });
  await expect(blockedRow).toHaveAccessibleName('Blocked players 1');
  await blockedRow.click();
  const blockedSheet = page.getByRole('dialog', { name: 'Blocked players' });
  const blocked = blockedSheet.getByRole('list', { name: 'Blocked players' });
  await blockedSheet.evaluate((sheet) =>
    Promise.all(sheet.getAnimations({ subtree: true }).map((animation) => animation.finished)),
  );
  const sheetViolations = await new AxeBuilder({ page }).include('dialog').analyze();
  expect(sheetViolations.violations.map(({ id }) => id)).toEqual([]);
  await expect(blocked).toHaveText(/Leo/);
  await blocked.getByRole('button', { name: 'Unblock Leo' }).click();
  await expect(blockedSheet.getByText('Leo unblocked.')).toBeVisible();
  await expect(blockedSheet.getByText("You haven't blocked anyone.")).toBeVisible();
  await blockedSheet.getByRole('button', { name: 'Close' }).click();
  await expect(blockedRow).toHaveAccessibleName('Blocked players None');

  await page.goto(`/r/${code}`);
  await openChatOnPhones(page);
  await expect(messages(page)).toContainText('leo after the block');
  await say(leo, 'leo after the unblock');
  await expect(messages(page)).toContainText('leo after the unblock');
  await leo.context().close();
  await ada.context().close();
});

test('a member reports another from the member list, blocks them from the thank-you, and the report reaches the admin queue', async ({
  page,
  request,
  browser,
}, testInfo) => {
  const pest = `Pest${Date.now().toString(36)}`;
  const code = await makeRoom(page, request);
  await pickChatName(page, 'Mia');
  const friend = await friendPage(browser, testInfo);
  await friend.goto('/');
  await signInFromHeader(friend, request, uniqueEmail('friend'));
  await friend.goto(`/r/${code}`);
  await pickChatName(friend, pest);
  await say(friend, 'spam spam spam');
  await expect(messages(page)).toContainText('spam spam spam');

  await showMembers(page);
  await memberMenu(page, pest);
  await panel(page)
    .getByRole('button', { name: `Report ${pest}` })
    .click();
  const report = page.getByRole('region', { name: `Report ${pest}` });
  await expect(report).toContainText(`Why are you reporting ${pest}?`);
  await expect(report).toContainText('the latest messages in this room');
  await report.getByRole('button', { name: 'Spam' }).click();
  await expect(report.getByRole('status')).toHaveText('Thanks for telling us');
  await report.getByRole('button', { name: `Block ${pest}` }).click();
  await expect(report.getByText(`${pest} is blocked.`)).toBeVisible();
  await report.getByRole('button', { name: 'Back to chat' }).last().click();
  await expect(messages(page)).not.toContainText('spam spam spam');
  await friend.context().close();

  const admin = await friendPage(browser, testInfo);
  await signInAsAdmin(admin, request);
  await admin.goto('/admin/chat-reports');
  const row = admin.getByRole('row').filter({ hasText: pest });
  await expect(row.getByRole('list', { name: 'Open reports' })).toHaveText('1 Spam');
  await row.getByRole('link', { name: pest }).click();
  const evidence = admin.getByRole('list', { name: 'Evidence, oldest first' });
  await expect(evidence.getByRole('listitem')).toHaveCount(1);
  await expect(evidence).toContainText('spam spam spam');
  await admin.context().close();
});

test('an admin hides a message and gives a strike: the messages leave the open room live, and the queue empties for that Account', async ({
  page,
  request,
  browser,
}, testInfo) => {
  const rude = `Mean${Date.now().toString(36)}`;
  const code = await makeRoom(page, request);
  await pickChatName(page, 'Mia');
  const friend = await friendPage(browser, testInfo);
  await friend.goto('/');
  await signInFromHeader(friend, request, uniqueEmail('friend'));
  await friend.goto(`/r/${code}`);
  await pickChatName(friend, rude);
  await say(friend, 'first nasty line');
  await say(friend, 'second nasty line');

  await messages(page).getByRole('button', { name: 'second nasty line' }).click();
  await messages(page)
    .getByRole('button', { name: `Report ${rude}'s message` })
    .click();
  const report = page.getByRole('region', { name: `Report ${rude}’s message` });
  await report.getByRole('button', { name: 'Mean or bullying' }).click();
  await expect(report.getByRole('status')).toHaveText('Thanks for telling us');
  await report.getByRole('button', { name: 'Back to chat' }).last().click();
  await expect(messages(page)).toContainText('first nasty line');

  const admin = await friendPage(browser, testInfo);
  await signInAsAdmin(admin, request);
  await admin.goto('/admin/chat-reports');
  const row = admin.getByRole('row').filter({ hasText: rude });
  await expect(row).toContainText('Chat on');
  await row.getByRole('link', { name: rude }).click();
  await expect(admin.getByRole('heading', { level: 1 })).toHaveText(rude);
  const decisions = admin.getByRole('complementary', { name: 'Chat access and decisions' });
  await expect(decisions).toContainText(
    `A strike now is ${rude}’s 1st in 180 days: chat paused for 24 hours.`,
  );

  const evidence = admin.getByRole('list', { name: 'Evidence, oldest first' });
  await evidence
    .getByRole('listitem')
    .filter({ hasText: 'first nasty line' })
    .getByRole('button', { name: 'Hide this message for everyone' })
    .click();
  await expect(decisions.getByRole('status')).toHaveText(
    'Message hidden for everyone in the room.',
  );
  await expect(
    evidence.getByRole('listitem').filter({ hasText: 'first nasty line' }),
  ).toContainText('Hidden for everyone');
  for (const viewer of [page, friend]) {
    await expect(messages(viewer)).not.toContainText('first nasty line');
    await expect(messages(viewer)).toContainText('second nasty line');
  }

  await decisions.getByRole('button', { name: 'Give a strike' }).click();
  const confirm = decisions.getByRole('group', { name: 'Confirm strike' });
  await expect(confirm).toContainText(
    `Give ${rude} a 1st strike: chat paused for 24 hours, 1 reported message is hidden for everyone, and the report is closed as upheld. ${rude} leaves the rooms they’re in now.`,
  );
  await confirm.getByRole('button', { name: 'Give the strike' }).click();
  await expect(decisions.getByRole('status')).toHaveText('Strike given.');
  await expect(decisions).toContainText('Paused until');
  await expect(decisions).toContainText('1 strike in 180 days');
  await expect(admin.getByText('No open reports', { exact: true })).toBeVisible();
  await expect(messages(page)).not.toContainText('second nasty line');
  await expect(panel(page)).toContainText('1 of 8 in this room');
  await showMembers(page);
  await expect(panel(page).getByRole('listitem')).toHaveText([/^Mia\s*You\s*Owner\s*Change name$/]);

  const paused = chatAccessCard(friend, 'Chat is paused');
  await expect(paused).toContainText('Chat comes back');
  await expect(paused.locator('time')).toHaveText(/\S/);
  await expect(paused).toContainText('found a message from you that broke the room rules');
  await expect(friend.getByLabel('Message your friends')).toHaveCount(0);
  await expectAccessibleCard(friend, paused);
  await expect(friend.getByRole('heading', { level: 1 })).toHaveText('Golf Orbit');

  await friend.goto('/game/golf-orbit');
  await friend.getByRole('button', { name: 'Play with friends' }).click();
  const explained = friend.getByRole('dialog', { name: 'Chat is paused' });
  await expect(explained).toContainText('Chat comes back');
  await expect(explained.locator('time')).toHaveText(/\S/);
  await expect(explained.getByRole('link', { name: 'Contact us' })).toHaveAttribute(
    'href',
    '/contact',
  );
  await expect(friend).toHaveURL(/\/game\/golf-orbit$/);

  await admin.goto('/admin/chat-reports');
  await expect(admin.getByRole('heading', { level: 1 })).toHaveText('Chat reports');
  await expect(admin.getByRole('row').filter({ hasText: rude })).toHaveCount(0);
  await friend.context().close();
  await admin.context().close();
});

test('an admin removes chat access now: the member leaves the room live, sees chat is off, and Play with friends says the same', async ({
  page,
  request,
  browser,
}, testInfo) => {
  const { code, friend } = await roomWithFriend(page, browser, testInfo, request);
  const status = await page.request.get(`/v1/rooms/${code}/me`);
  const { members } = (
    (await status.json()) as { data: { members: { memberId: string; you: boolean }[] } }
  ).data;
  const leo = members.find(({ you }) => !you)?.memberId ?? '';
  const admin = await friendPage(browser, testInfo);
  await signInAsAdmin(admin, request);

  const removed = await admin.request.post(`/v1/admin/accounts/${leo}/chat-access`, {
    data: { action: 'remove' },
    headers: { origin: new URL(admin.url()).origin },
  });
  expect(removed.status()).toBe(204);

  const off = chatAccessCard(friend, 'Chat is off for your account');
  await expect(off).toContainText('It stays off until an admin turns it back on.');
  await expect(off).not.toContainText('Chat comes back');
  await expect(panel(page)).toContainText('1 of 8 in this room');
  await expectAccessibleCard(friend, off);

  await friend.reload();
  await openChatOnPhones(friend);
  await expect(chatAccessCard(friend, 'Chat is off for your account')).toBeVisible();

  await friend.goto('/game/golf-orbit');
  await friend.getByRole('button', { name: 'Play with friends' }).click();
  const explained = friend.getByRole('dialog', { name: 'Chat is off for your account' });
  await expect(explained).toContainText('Think this is a mistake?');
  await explained.getByRole('button', { name: 'Close' }).click();
  await expect(explained).toBeHidden();
  await friend.context().close();
  await admin.context().close();
});

test('the chat box hint fits its field at 1280 px and 390 px', async ({ page, request }) => {
  const width = (page.viewportSize()?.width ?? 0) < 1024 ? 390 : 1280;
  await page.setViewportSize({ width, height: 844 });
  await makeRoom(page, request);
  await pickChatName(page, 'Mia');
  const field = panel(page).getByLabel('Message your friends');
  await expect(field).toBeVisible();
  const room = await field.evaluate((input: HTMLInputElement) => {
    const style = getComputedStyle(input);
    const context = document.createElement('canvas').getContext('2d');
    if (!context) return { text: Infinity, inner: 0 };
    context.font = style.font;
    return {
      text: context.measureText(input.placeholder).width,
      inner: input.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight),
    };
  });
  expect(room.text).toBeLessThanOrEqual(room.inner);
});
