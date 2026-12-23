import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import {
  type Browser,
  expect,
  type Page,
  type TestInfo,
  type WebSocketRoute,
} from '@playwright/test';
import { blockGameHosts } from './block-game-hosts';
import { signInFromHeader, uniqueEmail, useFreshClientIp } from './sign-in-steps';

export const roomUrl = /\/r\/([a-hjkmnp-z2-9]{8})$/;
export const roomUrlWithInvite = /\/r\/[a-hjkmnp-z2-9]{8}#invite$/;

export const panel = (page: Page) => page.getByRole('region', { name: /of 8 in this room/ });

export const chatDrawer = (page: Page) => page.getByRole('dialog', { name: 'Room chat' });
export const openChatButton = (page: Page) =>
  page.getByRole('button', { name: /^(Room chat|Chat)$/ });

export async function openChatOnPhones(page: Page) {
  if ((page.viewportSize()?.width ?? 0) >= 1024) return;
  if ((await openChatButton(page).getAttribute('aria-expanded')) !== 'true') {
    await openChatButton(page).click();
  }
  await expect(chatDrawer(page)).toBeVisible();
}

export async function closeChatOnPhones(page: Page) {
  if (!(await chatDrawer(page).isVisible())) return;
  await chatDrawer(page).getByRole('button', { name: 'Close room chat' }).click();
  await expect(chatDrawer(page)).toBeHidden();
}

export const controlsTab = (page: Page) => page.getByRole('button', { name: 'Show game controls' });

export async function showFullscreenControls(page: Page) {
  const exit = page.getByRole('button', { name: 'Exit fullscreen' });
  await expect(async () => {
    if (await controlsTab(page).isVisible()) await controlsTab(page).click({ timeout: 1000 });
    await expect(exit).toBeInViewport({ timeout: 1000 });
  }).toPass();
}

export async function leaveRoom(page: Page, line: string) {
  await openChatOnPhones(page);
  await panel(page).getByRole('button', { name: 'Leave room' }).click();
  const confirm = panel(page).getByRole('group', { name: 'Leave room' });
  await expect(confirm).toContainText(line);
  await confirm.getByRole('button', { name: 'Leave room' }).click();
  await expect(page.getByRole('region', { name: 'You left this room' })).toBeVisible();
}

export const voiceBar = (page: Page) => page.getByRole('region', { name: 'Voice', exact: true });

export const messages = (page: Page) => panel(page).getByRole('log', { name: 'Messages' });

export async function say(page: Page, text: string) {
  await panel(page).getByLabel('Message your friends').fill(text);
  await panel(page).getByRole('button', { name: 'Send' }).click();
  await expect(panel(page).getByLabel('Message your friends')).toHaveValue('');
}

const safeChatNameScript = fileURLToPath(
  new URL('../../../infra/ci/safe-chat-name.mjs', import.meta.url),
);

export const uniqueChatName = (prefix: string) =>
  execFileSync('node', [safeChatNameScript, prefix, String(Date.now())], { encoding: 'utf8' });

export async function pickChatName(page: Page, chatName: string) {
  await openChatOnPhones(page);
  const prompt = page.getByRole('region', { name: 'Pick a chat name' });
  await prompt.getByLabel('Chat name').fill(chatName);
  await prompt.getByRole('button', { name: 'Join the chat' }).click();
}

export async function makeRoom(page: Page, request: Parameters<typeof signInFromHeader>[1]) {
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

export async function friendPage(browser: Browser, testInfo: TestInfo): Promise<Page> {
  const context = await browser.newContext(testInfo.project.use);
  const page = await context.newPage();
  await blockGameHosts({ page });
  await useFreshClientIp(page, testInfo, '203.0.113');
  return page;
}

export async function joinAsFriend(
  browser: Browser,
  testInfo: TestInfo,
  request: Parameters<typeof signInFromHeader>[1],
  code: string,
  chatName = 'Leo',
) {
  const friend = await friendPage(browser, testInfo);
  await friend.goto('/');
  await signInFromHeader(friend, request, uniqueEmail('friend'));
  await friend.goto(`/r/${code}`);
  await pickChatName(friend, chatName);
  return friend;
}

export const roomTab = (page: Page, name: 'Chat' | 'Friends') =>
  panel(page).getByRole('tab', { name: name === 'Chat' ? 'Chat' : /^Friends \d$/ });

export async function showMembers(page: Page, shown = true) {
  await openChatOnPhones(page);
  const tab = roomTab(page, shown ? 'Friends' : 'Chat');
  await tab.click();
  await expect(tab).toHaveAttribute('aria-selected', 'true');
}

export async function blockInRoom(page: Page, chatName: string) {
  await panel(page)
    .getByRole('button', { name: `Block ${chatName}` })
    .click();
  const ask = panel(page).getByRole('group', { name: `Block ${chatName}` });
  await expect(ask).toContainText("you'll leave each other's friends list");
  await ask.getByRole('button', { name: 'Block', exact: true }).click();
  await expect(panel(page).getByRole('button', { name: `Unblock ${chatName}` })).toBeVisible();
}

export async function memberMenu(page: Page, chatName: string) {
  const more = panel(page).getByRole('button', { name: `More for ${chatName}` });
  if ((await more.getAttribute('aria-expanded')) !== 'true') await more.click();
  await expect(more).toHaveAttribute('aria-expanded', 'true');
}

export async function cuttableRealtime(page: Page) {
  let open = true;
  const sockets: WebSocketRoute[] = [];
  await page.routeWebSocket(/:3008\//, (socket) => {
    if (!open) return void socket.close();
    socket.connectToServer();
    sockets.push(socket);
  });
  return {
    connected: () => sockets.length,
    async cut() {
      open = false;
      await Promise.all(sockets.splice(0).map((socket) => socket.close()));
    },
    restore() {
      open = true;
    },
  };
}
