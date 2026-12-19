import { expect, type Locator, type Page, test } from '@playwright/test';
import type { SwipeGame } from '@wgp/api-contract';
import { swipeFeedMarker } from '../components/swipe/swipe-feed-marker';
import { gameHosts } from './block-game-hosts';
import { apiBaseUrl } from './site';

interface SentEvent {
  type: string;
  gameSlug: string;
  viewId: string;
  seq: number;
  durationMs?: number;
}

const fakeGamePage = `<!doctype html><html style="height:100%;touch-action:none"><body style="margin:0;height:100%;touch-action:none;background:#2b50e8">
<p id="touches">0</p>
<script>
let touches = 0;
for (const type of ['touchstart', 'touchmove']) {
  document.addEventListener(type, (event) => { event.preventDefault(); touches += 1; document.getElementById('touches').textContent = String(touches); }, { passive: false });
}
</script></body></html>`;

async function fakeGameHost(page: Page): Promise<string[]> {
  const requested: string[] = [];
  await page.route(gameHosts, (route) => {
    requested.push(route.request().url());
    return route.fulfill({ contentType: 'text/html', body: fakeGamePage });
  });
  return requested;
}

async function recordPlayEvents(page: Page): Promise<SentEvent[]> {
  const sent: SentEvent[] = [];
  await page.route('**/v1/events', async (route) => {
    sent.push(...(route.request().postDataJSON() as { events: SentEvent[] }).events);
    await route.fulfill({ status: 202 });
  });
  return sent;
}

function countGameFrames(page: Page): () => number {
  let most = 0;
  page.on('frameattached', () => {
    most = Math.max(most, page.frames().length - 1);
  });
  return () => Math.max(most, page.frames().length - 1);
}

async function swipeFeedGames(): Promise<SwipeGame[]> {
  const response = await fetch(`${apiBaseUrl}/v1/swipe-feed`);
  expect(response.status).toBe(200);
  const { data } = (await response.json()) as { data: SwipeGame[] };
  expect(data.length).toBeGreaterThanOrEqual(3);
  return data;
}

const card = (page: Page, title: string) => page.getByRole('article', { name: title });
const gameFrame = (page: Page) => page.locator('iframe');

async function swipeUp(page: Page, from: Locator) {
  const box = await from.boundingBox();
  if (!box) throw new Error('Nothing to swipe on');
  const x = box.x + box.width / 2;
  const startY = box.y + box.height / 2;
  const cdp = await page.context().newCDPSession(page);
  const point = (y: number) => [{ x, y }];
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: point(startY) });
  for (let step = 1; step <= 12; step += 1) {
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: point(startY - step * 40),
    });
    await page.waitForTimeout(16);
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await cdp.detach();
}

async function play(page: Page, title: string) {
  await card(page, title)
    .getByRole('button', { name: `Play ${title}` })
    .click();
  await expect(gameFrame(page)).toHaveCount(1);
  await expect(gameFrame(page)).toHaveAttribute('title', `Play ${title}`);
}

test.describe('on a touch phone', () => {
  test.skip(({ hasTouch }) => !hasTouch, 'touch emulation only');

  test('/swipe shows posters, loads no Game before a tap and exactly one frame after it', async ({
    page,
  }) => {
    const [first, second] = await swipeFeedGames();
    const requested = await fakeGameHost(page);
    const frames = countGameFrames(page);

    await page.goto('/swipe');

    await expect(page.getByRole('heading', { level: 2, name: first.title })).toBeVisible();
    await expect(card(page, first.title).locator('img').first()).toBeVisible();
    await expect(card(page, second.title)).toBeAttached();
    await page.waitForTimeout(1_000);
    expect(requested).toEqual([]);
    await expect(gameFrame(page)).toHaveCount(0);

    await play(page, first.title);

    await expect.poll(() => requested).toEqual([first.embedUrl]);
    expect(frames()).toBe(1);
  });

  test('a swipe on the Swipe strip moves on and removes the frame; a swipe on the frame does not', async ({
    page,
  }) => {
    const [first, second] = await swipeFeedGames();
    await fakeGameHost(page);
    const frames = countGameFrames(page);
    await page.goto('/swipe');
    await play(page, first.title);
    const game = page.frameLocator('iframe');
    await expect(game.locator('#touches')).toHaveText('0');

    await swipeUp(page, gameFrame(page));

    await expect(game.locator('#touches')).not.toHaveText('0');
    await page.waitForTimeout(1_000);
    await expect(page.getByText(`1 of ${(await swipeFeedGames()).length}`)).toBeVisible();
    await expect(gameFrame(page)).toHaveCount(1);

    await swipeUp(page, page.getByText('Swipe up here for the next game'));

    await expect(
      card(page, second.title).getByRole('button', { name: `Play ${second.title}` }),
    ).toBeInViewport();
    await expect(gameFrame(page)).toHaveCount(0);
    expect(frames()).toBe(1);
  });
});

test('Next moves on from a tap and from the keyboard, with one frame at most', async ({ page }) => {
  const [first, second, third] = await swipeFeedGames();
  await fakeGameHost(page);
  const frames = countGameFrames(page);
  await page.goto('/swipe');

  await play(page, first.title);
  await page.getByRole('button', { name: `Next game: ${second.title}` }).click();

  await expect(gameFrame(page)).toHaveCount(0);
  await expect(
    card(page, second.title).getByRole('button', { name: `Play ${second.title}` }),
  ).toBeInViewport();

  await play(page, second.title);
  const next = page.getByRole('button', { name: `Next game: ${third?.title}` });
  for (
    let tabs = 0;
    tabs < 12 && !(await next.evaluate((button) => button === document.activeElement));
    tabs += 1
  ) {
    await page.keyboard.press('Tab');
  }
  await expect(next).toBeFocused();
  await page.keyboard.press('Enter');

  await expect(gameFrame(page)).toHaveCount(0);
  await expect(
    card(page, third?.title ?? '').getByRole('button', { name: `Play ${third?.title}` }),
  ).toBeInViewport();
  expect(frames()).toBe(1);
});

test('a Play sends play_start, the last play_time on leaving, and shows in Keep playing', async ({
  page,
}) => {
  const [first, second] = await swipeFeedGames();
  await fakeGameHost(page);
  const sent = await recordPlayEvents(page);
  await page.goto('/swipe');

  await play(page, first.title);
  await expect.poll(() => sent.map(({ type }) => type)).toEqual(['play_start']);
  await page.waitForTimeout(1_200);
  await page.getByRole('button', { name: `Next game: ${second.title}` }).click();

  await expect.poll(() => sent.map(({ type }) => type)).toEqual(['play_start', 'play_time']);
  const [start, time] = sent;
  expect(start).toEqual({
    type: 'play_start',
    gameSlug: first.slug,
    viewId: expect.stringMatching(/^[0-9a-f-]{36}$/),
    seq: 0,
  });
  expect(time).toMatchObject({
    type: 'play_time',
    gameSlug: first.slug,
    viewId: start?.viewId,
    seq: 1,
  });
  expect(time?.durationMs).toBeGreaterThanOrEqual(1_000);

  await page.goto('/');
  await expect(
    page.getByRole('region', { name: 'Keep playing' }).getByRole('link', { name: first.title }),
  ).toBeVisible();
});

test('playing the same card again starts a fresh view', async ({ page }) => {
  const [first, second] = await swipeFeedGames();
  await fakeGameHost(page);
  const sent = await recordPlayEvents(page);
  await page.goto('/swipe');

  await play(page, first.title);
  await page.getByRole('button', { name: `Next game: ${second.title}` }).click();
  await expect(gameFrame(page)).toHaveCount(0);
  await card(page, first.title).scrollIntoViewIfNeeded();
  await expect(
    card(page, first.title).getByRole('button', { name: `Play ${first.title}` }),
  ).toBeInViewport();
  await play(page, first.title);

  await expect.poll(() => sent.filter(({ type }) => type === 'play_start').length).toBe(2);
  const [one, two] = sent.filter(({ type }) => type === 'play_start');
  expect(one?.viewId).not.toBe(two?.viewId);
});

test('/swipe is noindex and its HTML carries no personal data', async ({ page }) => {
  const response = await page.goto('/swipe');

  expect(response?.status()).toBe(200);
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
  expect(response?.headers()['set-cookie']).toBeUndefined();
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
  test(`${path} loads no swipe feed code`, async ({ page }) => {
    await page.route(gameHosts, (route) => route.abort());
    const scripts = await firstLoadScripts(page, path);

    expect(scripts.length).toBeGreaterThan(0);
    for (const script of scripts) expect(script).not.toContain(swipeFeedMarker);
  });
}

test('/swipe loads the swipe feed code, so the checks above can see it', async ({ page }) => {
  const scripts = await firstLoadScripts(page, '/swipe');

  expect(scripts.some((script) => script.includes(swipeFeedMarker))).toBe(true);
});
