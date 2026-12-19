import AxeBuilder from '@axe-core/playwright';
import {
  type APIRequestContext,
  type Browser,
  expect,
  type Page,
  test,
  type TestInfo,
} from '@playwright/test';
import { voiceMarker } from '../components/rooms/voice/voice-marker';
import { signInAsAdmin } from './admin-steps';
import { blockGameHosts } from './block-game-hosts';
import {
  chatDrawer,
  cuttableRealtime,
  friendPage,
  joinAsFriend,
  makeRoom,
  memberMenu,
  openChatOnPhones,
  panel,
  pickChatName,
  say,
  showMembers,
} from './room-steps';
import { signInFromHeader, uniqueEmail, useFreshClientIp } from './sign-in-steps';

test.use({
  launchOptions: {
    args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'],
  },
});

test.beforeEach(async ({ page }, testInfo) => {
  await blockGameHosts({ page });
  await useFreshClientIp(page, testInfo, '203.0.113');
});

interface VoiceProbe {
  microphoneAsks: number;
  streams: MediaStream[];
  connections: RTCPeerConnection[];
}

function watchVoice() {
  const probe: VoiceProbe = { microphoneAsks: 0, streams: [], connections: [] };
  Object.assign(window, { voiceProbe: probe });
  const devices = navigator.mediaDevices;
  const ask = devices.getUserMedia.bind(devices);
  devices.getUserMedia = async (constraints) => {
    probe.microphoneAsks += 1;
    const stream = await ask(constraints);
    probe.streams.push(stream);
    return stream;
  };
  const Native = window.RTCPeerConnection;
  window.RTCPeerConnection = class extends Native {
    constructor(configuration?: RTCConfiguration) {
      super(configuration);
      probe.connections.push(this);
    }
  };
}

const probe = (page: Page) =>
  page.evaluate(() => {
    const { microphoneAsks, streams } = (window as unknown as { voiceProbe: VoiceProbe })
      .voiceProbe;
    return {
      microphoneAsks,
      tracksLive: streams.flatMap((stream) => stream.getTracks()).map((track) => track.readyState),
    };
  });

const inboundAudioBytes = (page: Page) =>
  page.evaluate(async () => {
    let bytes = 0;
    for (const connection of (window as unknown as { voiceProbe: VoiceProbe }).voiceProbe
      .connections) {
      (await connection.getStats()).forEach(
        (report: { type: string; kind?: string; bytesReceived?: number }) => {
          if (report.type === 'inbound-rtp' && report.kind === 'audio') {
            bytes += report.bytesReceived ?? 0;
          }
        },
      );
    }
    return bytes;
  });

const tiles = (page: Page) => panel(page).getByRole('list', { name: 'In Voice' });

async function joinVoice(page: Page) {
  await openChatOnPhones(page);
  await panel(page).getByRole('button', { name: 'Join voice' }).click();
  await expect(tiles(page).getByRole('listitem', { name: 'You, mic on' })).toBeVisible();
}

const connectionsMade = (page: Page) =>
  page.evaluate(
    () => (window as unknown as { voiceProbe: VoiceProbe }).voiceProbe.connections.length,
  );

const tile = (page: Page, chatName: string) =>
  tiles(page).getByRole('listitem', { name: new RegExp(`^${chatName}`) });

async function expectConnected(page: Page, chatNames: string[]) {
  for (const chatName of chatNames) {
    await expect(tile(page, chatName)).toHaveAttribute('data-voice-state', 'connected', {
      timeout: 15_000,
    });
  }
}

const isMuted = (page: Page, chatName: string) =>
  tile(page, chatName)
    .locator('audio')
    .evaluate((audio: HTMLAudioElement) => audio.muted);

async function expectHearing(page: Page) {
  const before = await inboundAudioBytes(page);
  await expect.poll(() => inboundAudioBytes(page), { timeout: 15_000 }).toBeGreaterThan(before);
}

test('two Members join Voice and hear each other; Mic off shows on the other side; Leave voice ends the mic', async ({
  page,
  request,
  browser,
}, testInfo) => {
  await page.addInitScript(watchVoice);
  const code = await makeRoom(page, request);
  await pickChatName(page, 'Mia');
  const friend = await joinAsFriend(browser, testInfo, request, code);
  await friend.addInitScript(watchVoice);
  await friend.reload();
  await openChatOnPhones(friend);
  await expect(panel(friend)).toContainText('Nobody is in Voice yet');
  await expect(panel(friend)).toContainText('Voice is never recorded.');

  await joinVoice(page);
  await expect(panel(friend)).toContainText('Mia is in Voice');
  await joinVoice(friend);

  const leoForMia = tiles(page).getByRole('listitem', { name: /^Leo/ });
  const miaForLeo = tiles(friend).getByRole('listitem', { name: /^Mia/ });
  await expect(leoForMia).toHaveAttribute('data-voice-state', 'connected', { timeout: 15_000 });
  await expect(miaForLeo).toHaveAttribute('data-voice-state', 'connected', { timeout: 15_000 });
  await expectHearing(page);
  await expectHearing(friend);

  const micOff = panel(friend).getByRole('button', { name: 'Mic off' });
  await micOff.click();
  await expect(micOff).toHaveAttribute('aria-pressed', 'true');
  await expect(tiles(friend).getByRole('listitem', { name: 'You, mic off' })).toBeVisible();
  await expect(leoForMia).toHaveAccessibleName('Leo, mic off');
  await micOff.click();
  await expect(leoForMia).toHaveAccessibleName('Leo');

  expect((await probe(page)).tracksLive).toEqual(['live']);
  await panel(page).getByRole('button', { name: 'Leave voice' }).click();
  await expect(panel(page).getByRole('button', { name: 'Join voice' })).toBeVisible();
  expect((await probe(page)).tracksLive).toEqual(['ended']);
  await expect(miaForLeo).toBeHidden();
  await friend.context().close();
});

async function joinNamed(
  browser: Browser,
  testInfo: TestInfo,
  request: APIRequestContext,
  code: string,
  chatName: string,
) {
  const member = await friendPage(browser, testInfo);
  await member.addInitScript(watchVoice);
  await member.goto('/');
  await signInFromHeader(member, request, uniqueEmail('voice'));
  await member.goto(`/r/${code}`);
  await pickChatName(member, chatName);
  return member;
}

async function setBlock(page: Page, chatName: string, block: boolean) {
  await showMembers(page);
  if (block) await memberMenu(page, chatName);
  await panel(page)
    .getByRole('button', { name: `${block ? 'Block' : 'Unblock'} ${chatName}` })
    .click();
  await expect(
    panel(page).getByRole('button', { name: `${block ? 'Unblock' : 'Block'} ${chatName}` }),
  ).toBeVisible();
  await showMembers(page, false);
}

test('three Accounts: A blocks B, so A and B never connect in Voice while C connects with both, and nothing tells B', async ({
  page,
  request,
  browser,
}, testInfo) => {
  await page.addInitScript(watchVoice);
  const code = await makeRoom(page, request);
  await pickChatName(page, 'Mia');
  const leo = await joinNamed(browser, testInfo, request, code, 'Leo');
  const ada = await joinNamed(browser, testInfo, request, code, 'Ada');
  await openChatOnPhones(page);
  await expect(panel(page)).toContainText('3 of 8 in this room');
  await setBlock(page, 'Leo', true);

  await joinVoice(page);
  await joinVoice(leo);
  await joinVoice(ada);

  for (const [member, other] of [
    [ada, 'Mia'],
    [ada, 'Leo'],
    [page, 'Ada'],
    [leo, 'Ada'],
  ] as const) {
    await expect(tile(member, other)).toHaveAttribute('data-voice-state', 'connected', {
      timeout: 15_000,
    });
  }
  await expect(tile(page, 'Leo')).toHaveCount(0);
  await expect(tile(leo, 'Mia')).toHaveCount(0);
  expect(await connectionsMade(page)).toBe(1);
  expect(await connectionsMade(leo)).toBe(1);
  await expect(panel(leo)).not.toContainText(/blocked/i);

  await setBlock(page, 'Leo', false);
  await expect(tile(page, 'Leo')).toHaveAttribute('data-voice-state', 'connected', {
    timeout: 15_000,
  });
  await expect(tile(leo, 'Mia')).toHaveAttribute('data-voice-state', 'connected', {
    timeout: 15_000,
  });

  await setBlock(leo, 'Mia', true);
  await expect(tile(page, 'Leo')).toHaveCount(0);
  await expect(tile(leo, 'Mia')).toHaveCount(0);
  await expect(tile(page, 'Ada')).toHaveAttribute('data-voice-state', 'connected');
  await expect(tile(ada, 'Mia')).toHaveAttribute('data-voice-state', 'connected');
  await expect(tile(ada, 'Leo')).toHaveAttribute('data-voice-state', 'connected');
  await expect(panel(page)).not.toContainText(/blocked/i);
  await leo.context().close();
  await ada.context().close();
});

test('Report on a Voice tile opens the report view for that Member, and the report reaches the admin queue', async ({
  page,
  request,
  browser,
}, testInfo) => {
  const pest = `Pest${Date.now().toString(36)}`;
  await page.addInitScript(watchVoice);
  const code = await makeRoom(page, request);
  await pickChatName(page, 'Mia');
  const friend = await joinNamed(browser, testInfo, request, code, pest);
  await say(friend, 'you will hear me shout');
  await joinVoice(page);
  await joinVoice(friend);
  const pestTile = tile(page, pest);
  await expect(pestTile).toHaveAttribute('data-voice-state', 'connected', { timeout: 15_000 });

  await pestTile.getByRole('button', { name: `Options for ${pest}` }).click();
  await pestTile.getByRole('button', { name: `Report ${pest}` }).click();
  const report = page.getByRole('region', { name: `Report ${pest}` });
  await expect(report).toContainText(`Why are you reporting ${pest}?`);
  await expect(report).toContainText('Voice is never recorded');
  await report.getByRole('button', { name: 'Mean or bullying' }).click();
  await expect(report.getByRole('status')).toHaveText('Thanks for telling us');
  expect((await probe(page)).tracksLive).toEqual(['live']);
  await report.getByRole('button', { name: 'Back to chat' }).last().click();
  await expect(pestTile).toHaveAttribute('data-voice-state', 'connected');
  await friend.context().close();

  const admin = await friendPage(browser, testInfo);
  await signInAsAdmin(admin, request);
  await admin.goto('/admin/chat-reports');
  const row = admin.getByRole('row').filter({ hasText: pest });
  await expect(row.getByRole('list', { name: 'Open reports' })).toHaveText('1 Bullying');
  await row.getByRole('link', { name: pest }).click();
  await expect(admin.getByRole('list', { name: 'Evidence, oldest first' })).toContainText(
    'you will hear me shout',
  );
  await admin.context().close();
});

test('the room page loads no voice code and asks for no microphone until Join voice is tapped', async ({
  page,
  request,
}) => {
  await page.addInitScript(watchVoice);
  const code = await makeRoom(page, request);
  await pickChatName(page, 'Ada');
  const scripts: Promise<string>[] = [];
  page.on('response', (response) => {
    if (response.request().resourceType() === 'script') scripts.push(response.text());
  });

  await page.goto(`/r/${code}`);
  await openChatOnPhones(page);
  await expect(panel(page).getByRole('button', { name: 'Join voice' })).toBeVisible();
  await page.waitForLoadState('networkidle');

  for (const script of await Promise.all(scripts)) expect(script).not.toContain(voiceMarker);
  expect((await probe(page)).microphoneAsks).toBe(0);

  const voiceLoaded = page.waitForResponse(
    async (response) =>
      response.request().resourceType() === 'script' &&
      (await response.text()).includes(voiceMarker),
  );
  await panel(page).getByRole('button', { name: 'Join voice' }).click();
  await voiceLoaded;
  await expect.poll(async () => (await probe(page)).microphoneAsks).toBe(1);
});

test('four in Voice connect to each other, a fifth sees Voice is full, and can join once one leaves', async ({
  page,
  request,
  browser,
}, testInfo) => {
  test.slow();
  await page.addInitScript(watchVoice);
  const code = await makeRoom(page, request);
  await pickChatName(page, 'Mia');
  const names = ['Mia', 'Leo', 'Ava', 'Ivy', 'Zed'];
  const pages = [page];
  for (const name of names.slice(1)) {
    const friend = await joinAsFriend(browser, testInfo, request, code, name);
    await friend.addInitScript(watchVoice);
    await friend.reload();
    pages.push(friend);
  }
  const [mia, leo, ava, ivy, zed] = pages as [Page, Page, Page, Page, Page];

  for (const member of [mia, leo, ava, ivy]) await joinVoice(member);
  for (const [index, member] of [mia, leo, ava, ivy].entries()) {
    await expectConnected(
      member,
      names.slice(0, 4).filter((_, other) => other !== index),
    );
  }

  await openChatOnPhones(zed);
  await expect(panel(zed).getByRole('status').filter({ hasText: 'Voice is full' })).toContainText(
    'Mia, Leo, Ava and Ivy are in Voice; 4 is the most at once.',
  );
  await expect(panel(zed).getByRole('button', { name: 'Join voice' })).toBeHidden();
  await expect(panel(zed).getByLabel('Message your friends')).toBeEnabled();

  await panel(ivy).getByRole('button', { name: 'Leave voice' }).click();
  await expect(tile(mia, 'Ivy')).toBeHidden();
  await joinVoice(zed);
  await expectConnected(zed, ['Mia', 'Leo', 'Ava']);
  await expectConnected(mia, ['Leo', 'Ava', 'Zed']);
  await expectHearing(zed);
  for (const friend of pages.slice(1)) await friend.context().close();
});

test('the owner removes a Member in Voice, whose Voice ends at once and whose tile leaves the others', async ({
  page,
  request,
  browser,
}, testInfo) => {
  await page.addInitScript(watchVoice);
  const code = await makeRoom(page, request);
  await pickChatName(page, 'Mia');
  const friend = await joinAsFriend(browser, testInfo, request, code);
  await friend.addInitScript(watchVoice);
  await friend.reload();
  await joinVoice(page);
  await joinVoice(friend);
  await expectConnected(page, ['Leo']);
  await expectConnected(friend, ['Mia']);

  await showMembers(page);
  await panel(page).getByRole('button', { name: 'Remove', exact: true }).click();
  await panel(page).getByRole('button', { name: 'Remove Leo' }).click();

  await expect(
    friend.getByRole('region', { name: 'You were removed from this room' }),
  ).toBeVisible();
  await expect.poll(async () => (await probe(friend)).tracksLive).toEqual(['ended']);
  await showMembers(page, false);
  await expect(tile(page, 'Leo')).toBeHidden();
  await expect(tiles(page).getByRole('listitem')).toHaveCount(1);
  await friend.context().close();
});

test('after the room socket is cut and restored, two Members in Voice connect again without a reload', async ({
  page,
  request,
  browser,
}, testInfo) => {
  await page.addInitScript(watchVoice);
  const code = await makeRoom(page, request);
  await pickChatName(page, 'Mia');
  const friend = await joinAsFriend(browser, testInfo, request, code);
  const realtime = await cuttableRealtime(friend);
  await friend.addInitScript(watchVoice);
  await friend.reload();
  await joinVoice(page);
  await joinVoice(friend);
  await expectConnected(friend, ['Mia']);
  const before = await connectionsMade(friend);

  await realtime.cut();
  await expect(
    panel(friend).getByText('Reconnecting Voice… Your mic stays as you set it.'),
  ).toBeVisible();
  realtime.restore();

  await expect(panel(friend).getByText('Reconnecting Voice…')).toBeHidden({ timeout: 15_000 });
  await expect.poll(() => connectionsMade(friend)).toBeGreaterThan(before);
  await expectConnected(friend, ['Mia']);
  await expectConnected(page, ['Leo']);
  await expectHearing(friend);
  await expectHearing(page);
  await friend.context().close();
});

test('Mute silences a Member in Voice and unmute restores them; Voice is labelled, keyboard-reachable and passes axe', async ({
  page,
  request,
  browser,
}, testInfo) => {
  const violationsOn = async () =>
    (await new AxeBuilder({ page }).analyze()).violations.map(({ id }) => id);
  await page.addInitScript(watchVoice);
  await page.goto('/game/golf-orbit');
  const gamePage = new Set(await violationsOn());
  const code = await makeRoom(page, request);
  await pickChatName(page, 'Mia');
  const friend = await joinAsFriend(browser, testInfo, request, code);
  await friend.addInitScript(watchVoice);
  await friend.reload();
  await openChatOnPhones(page);
  const join = panel(page).getByRole('button', { name: 'Join voice' });
  await join.focus();
  await page.keyboard.press('Enter');
  await expect(tiles(page).getByRole('listitem', { name: 'You, mic on' })).toBeVisible();
  await joinVoice(friend);
  await expectConnected(page, ['Leo']);
  expect(await isMuted(page, 'Leo')).toBe(false);

  await tile(page, 'Leo').focus();
  await expect(tile(page, 'Leo')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(tile(page, 'Leo')).not.toBeFocused();
  const micOff = panel(page).getByRole('button', { name: 'Mic off' });
  await micOff.focus();
  await page.keyboard.press('Enter');
  await expect(micOff).toHaveAttribute('aria-pressed', 'true');
  await expect(tile(friend, 'Mia')).toHaveAccessibleName('Mia, mic off');
  await page.keyboard.press('Enter');
  await expect(micOff).toHaveAttribute('aria-pressed', 'false');
  expect((await violationsOn()).filter((id) => !gamePage.has(id))).toEqual([]);

  await showMembers(page);
  await expect(panel(page).getByRole('list', { name: 'Members' })).toContainText(/Leo\s*In Voice/);
  await panel(page).getByRole('button', { name: 'Mute Leo: hide messages and voice' }).click();
  await showMembers(page, false);
  await expect(tile(page, 'Leo')).toHaveAccessibleName('Leo, muted');
  expect(await isMuted(page, 'Leo')).toBe(true);
  expect(await isMuted(friend, 'Mia')).toBe(false);

  await showMembers(page);
  await panel(page).getByRole('button', { name: 'Muted Leo: hide messages and voice' }).click();
  await showMembers(page, false);
  expect(await isMuted(page, 'Leo')).toBe(false);
  await expect(tile(page, 'Leo')).toHaveAccessibleName(/^Leo(, talking)?$/);
  await friend.context().close();
});

test('on phones the dock and the fullscreen pill carry Mic off with the same state as the panel', async ({
  page,
  request,
}) => {
  test.skip((page.viewportSize()?.width ?? 0) >= 1024, 'the dock shows only below 1024 px');
  await page.addInitScript(watchVoice);
  await makeRoom(page, request);
  await pickChatName(page, 'Mia');
  if (await chatDrawer(page).isVisible()) await page.keyboard.press('Escape');

  await page.getByRole('button', { name: 'Join voice' }).click();
  await expect(chatDrawer(page)).toBeVisible();
  await expect(tiles(page).getByRole('listitem', { name: 'You, mic on' })).toBeVisible();
  await page.keyboard.press('Escape');
  const dockMic = page.getByRole('button', { name: 'Mic off' });
  await expect(dockMic).toHaveAttribute('aria-pressed', 'false');
  await dockMic.click();
  await expect(dockMic).toHaveAttribute('aria-pressed', 'true');
  await openChatOnPhones(page);
  await expect(tiles(page).getByRole('listitem', { name: 'You, mic off' })).toBeVisible();
  await page.keyboard.press('Escape');

  await page
    .getByRole('button', { name: /^(Play fullscreen|Fullscreen)$/ })
    .first()
    .click();
  await expect(page.getByRole('button', { name: 'Exit fullscreen' })).toBeVisible();
  const pillMic = page
    .getByRole('group', { name: 'Room' })
    .getByRole('button', { name: 'Mic off' });
  await expect(pillMic).toBeInViewport();
  await expect(pillMic).toHaveAttribute('aria-pressed', 'true');
  await pillMic.click();
  await expect(pillMic).toHaveAttribute('aria-pressed', 'false');
  await page.getByRole('button', { name: 'Exit fullscreen' }).click();
  expect((await probe(page)).tracksLive).toEqual(['live']);
});
