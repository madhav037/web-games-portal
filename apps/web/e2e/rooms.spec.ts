import AxeBuilder from '@axe-core/playwright';
import {
  type Browser,
  expect,
  type Page,
  test,
  type TestInfo,
  type WebSocketRoute,
} from '@playwright/test';
import { roomPanelMarker } from '../components/rooms/room-panel-marker';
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

const roomUrl = /\/r\/([a-hjkmnp-z2-9]{8})$/;
const roomUrlWithInvite = /\/r\/[a-hjkmnp-z2-9]{8}#invite$/;

const panel = (page: Page) => page.getByRole('region', { name: /of 8 in this room/ });
const messages = (page: Page) => panel(page).getByRole('log', { name: 'Messages' });

async function say(page: Page, text: string) {
  await panel(page).getByLabel('Message your friends').fill(text);
  await panel(page).getByRole('button', { name: 'Send' }).click();
  await expect(panel(page).getByLabel('Message your friends')).toHaveValue('');
}

async function cuttableRealtime(page: Page) {
  let open = true;
  const sockets: WebSocketRoute[] = [];
  await page.routeWebSocket(/:3008\//, (socket) => {
    if (!open) return void socket.close();
    socket.connectToServer();
    sockets.push(socket);
  });
  return {
    async cut() {
      open = false;
      await Promise.all(sockets.splice(0).map((socket) => socket.close()));
    },
    restore() {
      open = true;
    },
  };
}

const chatDrawer = (page: Page) => page.getByRole('dialog', { name: 'Room chat' });
const openChatButton = (page: Page) => page.getByRole('button', { name: /^(Room chat|Chat)$/ });

async function openChatOnPhones(page: Page) {
  if ((page.viewportSize()?.width ?? 0) >= 1024) return;
  await openChatButton(page).click();
  await expect(chatDrawer(page)).toBeVisible();
}

async function pickChatName(page: Page, chatName: string) {
  await openChatOnPhones(page);
  const prompt = page.getByRole('region', { name: 'Pick a chat name' });
  await prompt.getByLabel('Chat name').fill(chatName);
  await prompt.getByRole('button', { name: 'Join the chat' }).click();
}

async function makeRoom(page: Page, request: Parameters<typeof signInFromHeader>[1]) {
  await page.goto('/');
  await signInFromHeader(page, request, uniqueEmail('owner'));
  await page.goto('/game/golf-orbit');
  await page.getByRole('button', { name: 'Play with friends' }).click();
  await expect(page).toHaveURL(roomUrlWithInvite);
  const invite = page.getByRole('dialog', { name: 'Your room is ready' });
  await expect(invite.getByText(roomUrl)).toBeVisible();
  await invite.getByRole('button', { name: 'Start playing' }).click();
  await expect(invite).toBeHidden();
  await expect(page).toHaveURL(roomUrl);
  return roomUrl.exec(page.url())?.[1] ?? '';
}

async function friendPage(browser: Browser, testInfo: TestInfo): Promise<Page> {
  const context = await browser.newContext(testInfo.project.use);
  const page = await context.newPage();
  await blockGameHosts({ page });
  await useFreshClientIp(page, testInfo, '203.0.113');
  return page;
}

test('two Accounts: one makes a room, the other joins from the link, and both see both names with the owner marked', async ({
  page,
  request,
  browser,
}, testInfo) => {
  const code = await makeRoom(page, request);
  await pickChatName(page, 'Mia');
  await expect(panel(page).getByRole('listitem')).toHaveText([/^Mia\s*You\s*Owner$/]);
  await expect(panel(page)).toContainText('1 of 8 in this room');

  const friend = await friendPage(browser, testInfo);
  await friend.goto('/');
  await signInFromHeader(friend, request, uniqueEmail('friend'));
  await friend.goto(`/r/${code.toUpperCase()}`);
  await expect(friend.getByRole('heading', { level: 1 })).toHaveText('Golf Orbit');
  await pickChatName(friend, 'Leo');

  await expect(panel(friend).getByRole('listitem')).toHaveText([/^Mia\s*Owner$/, /^Leo\s*You$/]);
  await expect(panel(friend)).toContainText('2 of 8 in this room');
  await page.reload();
  await openChatOnPhones(page);
  await expect(panel(page).getByRole('listitem')).toHaveText([/^Mia\s*You\s*Owner$/, /^Leo$/]);

  await friend.goto(`/r/${code}`);
  await openChatOnPhones(friend);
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

  await expect(panel(page).getByRole('list', { name: 'Members' })).toContainText('Leo');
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
  await expect(sheet.getByRole('heading', { name: 'Sign in to play with friends' })).toBeVisible();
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
  const guest = page.getByRole('region', { name: 'Sign in to chat with your friends' });
  await expect(guest).toContainText('The game works without an account');
  await guest.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
});

test('an unknown room code shows the Game not-found page with a 404 status', async ({ page }) => {
  const response = await page.goto('/r/zzzz2345');

  expect(response?.status()).toBe(404);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('This game has left the arcade');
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
  test(`${path} loads no room chat code and opens no WebSocket`, async ({ page }) => {
    const sockets: string[] = [];
    page.on('websocket', (socket) => sockets.push(socket.url()));

    const scripts = await firstLoadScripts(page, path);

    expect(scripts.length).toBeGreaterThan(0);
    for (const script of scripts) {
      expect(script).not.toContain(roomPanelMarker);
      expect(script).not.toContain('engine.io');
    }
    expect(sockets).toEqual([]);
  });
}

test('the room page loads the room panel and the Socket.IO client, so the checks above can see them', async ({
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
  const socketClientLoaded = loaded('engine.io');

  await page.goto(`/r/${code}`);

  await Promise.all([panelLoaded, socketClientLoaded]);
  await expect.poll(() => sockets).toEqual([expect.stringMatching(/^ws:\/\/localhost:3008\//)]);
});

async function joinAsFriend(
  browser: Browser,
  testInfo: TestInfo,
  request: Parameters<typeof signInFromHeader>[1],
  code: string,
) {
  const friend = await friendPage(browser, testInfo);
  await friend.goto('/');
  await signInFromHeader(friend, request, uniqueEmail('friend'));
  await friend.goto(`/r/${code}`);
  await pickChatName(friend, 'Leo');
  return friend;
}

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
  await expect(pill).toBeInViewport();
  await pill.click();

  await expect(chatDrawer(page)).toBeInViewport();
  await say(page, 'hello from fullscreen');
  await expect(messages(page)).toContainText('hello from fullscreen');
  await chatDrawer(page).getByRole('button', { name: 'Close room chat' }).click();
  await expect(chatDrawer(page)).toBeHidden();
  await expect(pill).toBeFocused();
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
  expect((await violationsOn()).filter((id) => !gamePage.has(id))).toEqual([]);
});
