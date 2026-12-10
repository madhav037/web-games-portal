import { expect, type Page, test } from '@playwright/test';
import { blockGameHosts } from './block-game-hosts';
import { apiBaseUrl } from './site';

interface SentEvent {
  type: string;
  gameSlug: string;
  viewId: string;
  seq: number;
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
