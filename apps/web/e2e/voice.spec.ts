import { expect, type Page, test } from '@playwright/test';
import { voiceMarker } from '../components/rooms/voice/voice-marker';
import { blockGameHosts } from './block-game-hosts';
import { joinAsFriend, makeRoom, openChatOnPhones, panel, pickChatName } from './room-steps';
import { useFreshClientIp } from './sign-in-steps';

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
