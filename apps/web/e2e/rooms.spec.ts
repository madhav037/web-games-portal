import { type Browser, expect, type Page, test, type TestInfo } from '@playwright/test';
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

const panel = (page: Page) => page.getByRole('region', { name: /In this room/ });

async function pickChatName(page: Page, chatName: string) {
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
  await expect(panel(page).getByRole('listitem')).toHaveText([/^Mia\s*You\s*Owner$/, /^Leo$/]);

  await friend.goto(`/r/${code}`);
  await expect(panel(friend).getByRole('listitem')).toHaveCount(2);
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

test('the room page loads the room panel code, so the marker check above can see it', async ({
  page,
  request,
}) => {
  const code = await makeRoom(page, request);
  const panelLoaded = page.waitForResponse(
    async (response) =>
      response.request().resourceType() === 'script' &&
      (await response.text()).includes(roomPanelMarker),
  );

  await page.goto(`/r/${code}`);

  await panelLoaded;
});
