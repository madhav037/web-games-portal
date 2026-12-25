import { expect, type Page, test } from '@playwright/test';
import { blockGameHosts } from './block-game-hosts';
import { apiBaseUrl } from './site';

interface SentEvent {
  type: string;
  gameSlug: string;
  viewId: string;
  seq: number;
  durationMs?: number;
}

test.beforeEach(blockGameHosts);

async function recordPlayEvents(page: Page, status = 202): Promise<SentEvent[]> {
  const sent: SentEvent[] = [];
  await page.route('**/v1/events', async (route) => {
    const body = route.request().postDataJSON() as { events: SentEvent[] };
    sent.push(...body.events);
    await route.fulfill({ status });
  });
  return sent;
}

function countEventsPerRequest(page: Page): number[] {
  const counts: number[] = [];
  page.on('request', (request) => {
    if (new URL(request.url()).pathname !== '/v1/events') return;
    counts.push((request.postDataJSON() as { events: SentEvent[] }).events.length);
  });
  return counts;
}

async function expectOnePlayStart(page: Page, sent: SentEvent[], gameSlug: string) {
  await expect(page.getByText(/^Loading /)).toBeHidden({ timeout: 10_000 });
  await expect.poll(() => sent.length).toBe(1);
  await page.waitForTimeout(1_000);
  expect(sent).toEqual([
    { type: 'play_start', gameSlug, viewId: expect.stringMatching(/^[0-9a-f-]{36}$/), seq: 0 },
  ]);
}

test('opening a Game page sends exactly one play_start once the frame loads', async ({ page }) => {
  const sent = await recordPlayEvents(page);

  await page.goto('/game/master-chess');

  await expectOnePlayStart(page, sent, 'master-chess');
});

test('a Challenge link page sends its play_start too', async ({ page, request }) => {
  const created = await request.post(`${apiBaseUrl}/v1/challenges`, {
    data: { gameSlug: 'golf-orbit', messageKey: 'play-with-me' },
    headers: { 'x-forwarded-for': `198.51.100.${Math.floor(Math.random() * 250)}` },
  });
  const { code } = ((await created.json()) as { data: { code: string } }).data;
  const sent = await recordPlayEvents(page);

  await page.goto(`/c/${code}`);

  await expectOnePlayStart(page, sent, 'golf-orbit');
});

test('play events write no cookie and nothing to storage', async ({ page, context }) => {
  const sent = await recordPlayEvents(page);

  await page.goto('/game/master-chess');
  await expect.poll(() => sent.length).toBe(1);

  expect(await context.cookies()).toEqual([]);
  const stored = await page.evaluate(() => ({
    local: Object.entries(localStorage),
    session: Object.entries(sessionStorage),
  }));
  const keys = [...stored.local, ...stored.session].map(([key]) => key);
  expect(keys.filter((key) => /event|view.?id|seq/i.test(key))).toEqual([]);
  expect(JSON.stringify(stored)).not.toContain(sent[0]?.viewId);
});

test('the Game still plays and no error shows when /v1/events fails', async ({ page }) => {
  const sent = await recordPlayEvents(page, 503);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));

  await page.goto('/game/master-chess');

  await expect.poll(() => sent.length).toBe(1);
  await expect(page.getByText('Loading Master Chess')).toBeHidden();
  await expect(page.getByTitle('Play Master Chess')).toBeVisible();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Master Chess');
  expect(errors).toEqual([]);
});

test('the site refuses play events sent from another site', async ({ request }) => {
  const response = await request.post('/v1/events', {
    data: {
      events: [
        {
          type: 'play_start',
          gameSlug: 'master-chess',
          viewId: '0193f0c8-7b2a-7cde-8f00-000000000001',
          seq: 0,
        },
      ],
    },
    headers: { origin: 'https://evil.example', 'x-forwarded-for': '198.51.100.251' },
  });

  expect(response.status()).toBe(403);
  expect(await response.json()).toMatchObject({ error: { code: 'FORBIDDEN_ORIGIN' } });
});

async function setVisibility(page: Page, state: 'visible' | 'hidden') {
  await page.evaluate((visibilityState) => {
    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      get: () => visibilityState,
    });
    document.dispatchEvent(new Event('visibilitychange'));
  }, state);
}

const playTimes = (sent: SentEvent[]) => sent.filter((event) => event.type === 'play_time');

function expectVisibleTimes(sent: SentEvent[], visibleMs: number[]) {
  const times = playTimes(sent);
  expect(times.map(({ seq }) => seq)).toEqual(visibleMs.map((_, index) => index + 1));
  times.forEach(({ durationMs = 0 }, index) => {
    expect(durationMs).toBeGreaterThanOrEqual(visibleMs[index] ?? 0);
    expect(durationMs).toBeLessThan((visibleMs[index] ?? 0) + 5_000);
  });
}

test.describe('minutes played', () => {
  test.beforeEach(async ({ page }) => {
    await page.clock.install();
  });

  test('counts a play_time every 60 seconds while the Game is visible and sends five in one request', async ({
    page,
  }) => {
    const eventsPerRequest = countEventsPerRequest(page);
    const sent = await recordPlayEvents(page);
    await page.goto('/game/master-chess');
    await expectOnePlayStart(page, sent, 'master-chess');
    const viewId = sent[0]?.viewId;

    for (let minute = 1; minute <= 4; minute += 1) await page.clock.fastForward(60_000);
    await page.waitForTimeout(500);
    expect(playTimes(sent)).toEqual([]);
    await page.clock.fastForward(60_000);
    await expect.poll(() => playTimes(sent).length).toBe(5);

    expect(eventsPerRequest).toEqual([1, 5]);
    expect(new Set(playTimes(sent).map((event) => event.viewId))).toEqual(new Set([viewId]));
    expectVisibleTimes(sent, [60_000, 60_000, 60_000, 60_000, 60_000]);
  });

  test('hiding the page sends the minutes still waiting together with the rest', async ({
    page,
  }) => {
    const eventsPerRequest = countEventsPerRequest(page);
    const sent = await recordPlayEvents(page);
    await page.goto('/game/master-chess');
    await expectOnePlayStart(page, sent, 'master-chess');

    await page.clock.fastForward(60_000);
    await page.clock.fastForward(60_000);
    await page.clock.fastForward(20_000);
    await setVisibility(page, 'hidden');
    await expect.poll(() => playTimes(sent).length).toBe(3);

    expect(eventsPerRequest).toEqual([1, 3]);
    expectVisibleTimes(sent, [60_000, 60_000, 20_000]);
  });

  test('hiding the page sends the visible time and time while hidden is not counted', async ({
    page,
  }) => {
    const sent = await recordPlayEvents(page);
    await page.goto('/game/master-chess');
    await expectOnePlayStart(page, sent, 'master-chess');

    await page.clock.fastForward(20_000);
    await setVisibility(page, 'hidden');
    await expect.poll(() => playTimes(sent).length).toBe(1);

    await page.clock.fastForward(180_000);
    await page.waitForTimeout(500);
    expect(playTimes(sent)).toHaveLength(1);

    await setVisibility(page, 'visible');
    await page.clock.fastForward(30_000);
    await setVisibility(page, 'hidden');
    await expect.poll(() => playTimes(sent).length).toBe(2);

    expectVisibleTimes(sent, [20_000, 30_000]);
  });

  test('leaving the page sends the last visible time once', async ({ page }) => {
    const sent = await recordPlayEvents(page);
    await page.goto('/game/master-chess');
    await expectOnePlayStart(page, sent, 'master-chess');

    await page.clock.fastForward(15_000);
    await page.evaluate(() => {
      window.dispatchEvent(new PageTransitionEvent('pagehide'));
      Object.defineProperty(document, 'visibilityState', {
        configurable: true,
        get: () => 'hidden',
      });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await expect.poll(() => playTimes(sent).length).toBe(1);
    await page.waitForTimeout(500);

    expectVisibleTimes(sent, [15_000]);
  });
});
