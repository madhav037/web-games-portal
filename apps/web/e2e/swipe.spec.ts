import AxeBuilder from '@axe-core/playwright';
import { expect, type Locator, type Page, test } from '@playwright/test';
import type { SwipeGame } from '@wgp/api-contract';
import { swipeFeedMarker } from '../components/swipe/swipe-feed-marker';
import { recentGame, recentGamesKey } from '../lib/recent-games';
import { gameHosts } from './block-game-hosts';
import { signInFromHeader, uniqueEmail, useFreshClientIp } from './sign-in-steps';
import { apiBaseUrl } from './site';

interface SentEvent {
  type: string;
  gameSlug: string;
  viewId: string;
  seq: number;
  durationMs?: number;
}

type Point = { x: number; y: number };

const fakeGamePage = `<!doctype html><html style="height:100%;touch-action:none"><body style="margin:0;height:100%;touch-action:none;background:#2b50e8">
<p id="touches">0</p>
<script>
let touches = 0;
for (const type of ['touchstart', 'touchmove']) {
  document.addEventListener(type, (event) => { event.preventDefault(); touches += 1; document.getElementById('touches').textContent = String(touches); }, { passive: false });
}
</script></body></html>`;

const videoWithFakeClip = 'sudoku-online';

async function fakeGameHost(page: Page): Promise<string[]> {
  const requested: string[] = [];
  await page.route(gameHosts, (route) => {
    const url = route.request().url();
    if (url.endsWith('.mp4')) return route.abort();
    requested.push(url);
    return route.fulfill({ contentType: 'text/html', body: fakeGamePage });
  });
  return requested;
}

const hintAlreadyShown = (page: Page) =>
  page.addInitScript(() => localStorage.setItem('swipe-hint-shown', '1'));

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
const playButton = (page: Page, title: string) =>
  card(page, title).getByRole('button', { name: `Play ${title}` });
const keepPlaying = (page: Page, title: string) =>
  card(page, title).getByRole('button', { name: `Keep playing ${title}` });
const menuButton = (page: Page) => page.getByRole('button', { name: 'Menu', exact: true });
const infoCard = (page: Page, title: string) => card(page, title).locator('[data-card]');
const touches = (page: Page) => page.frameLocator('iframe').locator('#touches');

async function centre(locator: Locator): Promise<Point> {
  const box = await locator.boundingBox();
  if (!box) throw new Error('Nothing to touch');
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

async function touchDrag(page: Page, from: Point, to: Point, steps = 12) {
  const cdp = await page.context().newCDPSession(page);
  const at = (step: number) => [
    {
      x: from.x + ((to.x - from.x) * step) / steps,
      y: from.y + ((to.y - from.y) * step) / steps,
    },
  ];
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: at(0) });
  for (let step = 1; step <= steps; step += 1) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: at(step) });
    await page.waitForTimeout(16);
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await cdp.detach();
}

async function touchTap(page: Page, point: Point) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await cdp.detach();
}

async function swipeUp(page: Page, from: Point) {
  await touchDrag(page, from, { x: from.x, y: from.y - 480 });
}

const pictureSpot = async (page: Page): Promise<Point> => {
  const viewport = page.viewportSize();
  if (!viewport) throw new Error('No viewport');
  return { x: viewport.width / 2, y: viewport.height / 4 };
};

async function play(page: Page, title: string) {
  await playButton(page, title).click();
  await expect(gameFrame(page)).toHaveCount(1);
  await expect(gameFrame(page)).toHaveAttribute('title', `Play ${title}`);
}

async function showCard(page: Page, title: string) {
  const inView = () => page.locator('li:not([inert]) > article').getAttribute('aria-label');
  for (let step = 0; step < 25 && !(await inView())?.endsWith(`: ${title}`); step += 1) {
    await page.keyboard.press('ArrowDown');
  }
  await expect(playButton(page, title)).toBeInViewport();
}

const openFeedHydrated = (page: Page) => page.goto('/swipe', { waitUntil: 'networkidle' });

test.describe('on a touch phone', () => {
  test.skip(({ hasTouch }) => !hasTouch, 'touch emulation only');
  test.beforeEach(({ page }) => hintAlreadyShown(page));

  test('a swipe over the picture changes the Game without loading one', async ({ page }) => {
    const [first, second] = await swipeFeedGames();
    const requested = await fakeGameHost(page);
    await openFeedHydrated(page);
    await expect(playButton(page, first.title)).toBeInViewport();

    await swipeUp(page, await pictureSpot(page));

    await expect(playButton(page, second.title)).toBeInViewport();
    await expect(playButton(page, first.title)).not.toBeInViewport();
    expect(requested).toEqual([]);
    await expect(gameFrame(page)).toHaveCount(0);
  });

  test('a tap on the picture starts the Game; its taps and swipes then reach the Game, not the feed', async ({
    page,
  }) => {
    const [first] = await swipeFeedGames();
    const requested = await fakeGameHost(page);
    const frames = countGameFrames(page);
    await openFeedHydrated(page);
    await page.waitForTimeout(500);
    expect(requested).toEqual([]);

    await touchTap(page, await pictureSpot(page));

    await expect(gameFrame(page)).toHaveCount(1);
    await expect.poll(() => requested).toEqual([first.embedUrl]);
    await expect(infoCard(page, first.title)).toBeHidden();
    await expect(page.getByRole('navigation', { name: 'Main' })).toBeHidden();
    await expect(touches(page)).toHaveText('0');

    await touchTap(page, await pictureSpot(page));
    await expect(touches(page)).toHaveText('1');

    await swipeUp(page, await pictureSpot(page));

    await expect.poll(async () => Number(await touches(page).textContent())).toBeGreaterThan(2);
    await expect(gameFrame(page)).toHaveCount(1);
    await expect(gameFrame(page)).toHaveAttribute('title', `Play ${first.title}`);
    expect(frames()).toBe(1);
  });

  test('a tap on the Menu button returns to the same Game; a swipe up on it moves on and removes the frame', async ({
    page,
  }) => {
    const [first, second] = await swipeFeedGames();
    await fakeGameHost(page);
    const frames = countGameFrames(page);
    await openFeedHydrated(page);
    await playButton(page, first.title).tap();
    await expect(gameFrame(page)).toHaveCount(1);
    await touchTap(page, await pictureSpot(page));
    await expect(touches(page)).toHaveText('1');

    await menuButton(page).tap();

    await expect(keepPlaying(page, first.title)).toBeInViewport();
    await expect(page.getByRole('navigation', { name: 'Main' })).toBeVisible();
    await expect(gameFrame(page)).toHaveCount(1);
    await expect(touches(page)).toHaveText('1');

    await keepPlaying(page, first.title).tap();
    await expect(infoCard(page, first.title)).toBeHidden();
    await expect(touches(page)).toHaveText('1');

    await swipeUp(page, await centre(menuButton(page)));

    await expect(playButton(page, second.title)).toBeInViewport();
    await expect(gameFrame(page)).toHaveCount(0);
    await expect(menuButton(page)).toBeHidden();
    expect(frames()).toBe(1);
  });

  test('a straight sideways swipe over the picture starts nothing', async ({ page }) => {
    const requested = await fakeGameHost(page);
    await openFeedHydrated(page);
    const { y } = await pictureSpot(page);
    for (const [from, to] of [
      [300, 90],
      [90, 300],
    ] as const) {
      await touchDrag(page, { x: from, y }, { x: to, y: y + 4 });
      await page.waitForTimeout(300);
      await expect(gameFrame(page)).toHaveCount(0);
    }
    expect(requested).toEqual([]);
  });

  test('the messages of a card are readable and cover none of its buttons', async ({ page }) => {
    const [first] = await swipeFeedGames();
    if (!first) throw new Error('No Games');
    await page.route('**/v1/reports', (route) => route.fulfill({ status: 202, json: {} }));
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'share', { value: undefined });
      Object.defineProperty(navigator, 'clipboard', {
        value: { writeText: () => Promise.resolve() },
      });
    });
    const here = card(page, first.title);
    const clear = async (message: Locator, width: number) => {
      await expect(message).toBeVisible();
      await page.waitForTimeout(600);
      const box = await message.boundingBox();
      if (!box) throw new Error('No message');
      expect(box.x, `left at ${width}`).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width, `right at ${width}`).toBeLessThanOrEqual(width);
      const top = (await infoCard(page, first.title).boundingBox())?.y ?? 0;
      expect(box.y + box.height, `above the card at ${width}`).toBeLessThanOrEqual(top);
      return box;
    };
    for (const width of [360, 390, 412]) {
      await page.setViewportSize({ width, height: 800 });
      await openFeedHydrated(page);
      await here.getByRole('button', { name: 'Share this game' }).tap();
      await clear(here.locator('[data-bubble]'), width);
      await here.getByRole('button', { name: 'Report a problem' }).tap();
      await here.getByRole('button', { name: 'It freezes or gets stuck' }).tap();
      const thanks = here.locator('[data-thanks]');
      await expect(thanks).toContainText('Thanks for telling us');
      expect((await clear(thanks, width)).width).toBeGreaterThan(width * 0.8);
    }
    await page.evaluate(() => localStorage.clear());
    await openFeedHydrated(page);
    await here.getByRole('button', { name: 'Like', exact: true }).tap();
    await clear(here.getByText('so your vote counts'), 412);
  });

  test('Back from a Game page returns to the same card', async ({ page }) => {
    const [, second] = await swipeFeedGames();
    if (!second) throw new Error('No Games');
    await fakeGameHost(page);
    await openFeedHydrated(page);
    await swipeUp(page, await pictureSpot(page));
    await expect(playButton(page, second.title)).toBeInViewport();
    await card(page, second.title).getByRole('link', { name: second.title }).tap();
    await expect(page).toHaveURL(`/game/${second.slug}`);
    await page.waitForTimeout(1000);
    await page.goBack();
    await expect(playButton(page, second.title)).toBeInViewport();
    await expect(card(page, second.title)).toHaveAccessibleName(/^Game 2 of/);
  });

  test('a button tapped straight after a swipe still works', async ({ page }) => {
    const [, second] = await swipeFeedGames();
    await fakeGameHost(page);
    await openFeedHydrated(page);

    await swipeUp(page, await pictureSpot(page));
    await expect(playButton(page, second.title)).toBeInViewport();
    await page.waitForTimeout(400);
    await touchTap(page, await centre(playButton(page, second.title)));

    await expect(gameFrame(page)).toHaveAttribute('title', `Play ${second.title}`);
  });

  test('the Menu button fades, moves sideways while the Game keeps running, and leaves its old place to the Game', async ({
    page,
  }) => {
    const [first] = await swipeFeedGames();
    await fakeGameHost(page);
    await openFeedHydrated(page);
    await playButton(page, first.title).tap();
    await expect(gameFrame(page)).toHaveCount(1);
    const button = menuButton(page);

    const target = await button.boundingBox();
    expect(target?.width).toBe(44);
    expect(target?.height).toBe(44);
    const viewport = page.viewportSize();
    expect(target && viewport && viewport.height - (target.y + target.height)).toBe(4);
    await expect(button).toHaveCSS('opacity', '1');
    await expect(button).toHaveCSS('opacity', '0.4', { timeout: 3_000 });

    const before = await centre(button);
    await touchDrag(page, before, { x: (viewport?.width ?? 400) - 10, y: before.y });

    const after = await centre(button);
    await expect.poll(async () => (await centre(button)).x).toBeGreaterThan(before.x + 100);
    expect(after.y).toBeCloseTo(before.y, 0);
    await expect(gameFrame(page)).toHaveCount(1);
    await expect(infoCard(page, first.title)).toBeHidden();

    await touchTap(page, before);
    await expect(touches(page)).toHaveText('1');
    await expect(gameFrame(page)).toHaveCount(1);
  });

  test('the one-time hint shows on the first Play only', async ({ page }) => {
    const [first, second] = await swipeFeedGames();
    await fakeGameHost(page);
    await page.addInitScript(() => {
      if (!sessionStorage.getItem('reloaded')) localStorage.removeItem('swipe-hint-shown');
      sessionStorage.setItem('reloaded', '1');
    });
    const hint = page.getByText('Tap the button for the menu, swipe up on it for the next game');
    await openFeedHydrated(page);

    await playButton(page, first.title).tap();
    await expect(hint).toBeVisible();
    await expect(hint).toHaveCSS('opacity', '1');

    await page.reload({ waitUntil: 'networkidle' });
    await playButton(page, second.title).tap();
    await expect(gameFrame(page)).toHaveCount(1);
    await expect(hint).toHaveCSS('opacity', '0');
  });
});

test.describe('the picture', () => {
  test('is the Feed’s muted gameplay clip on the card in view, with the Thumbnail when it fails', async ({
    page,
  }) => {
    const games = await swipeFeedGames();
    const withClip = games.find(({ slug }) => slug === videoWithFakeClip);
    if (!withClip?.previewVideoUrl) throw new Error(`${videoWithFakeClip} has no fake clip`);
    const clipRequests: string[] = [];
    await fakeGameHost(page);
    await page.route('**/*.mp4', (route) => {
      clipRequests.push(route.request().url());
      return route.abort();
    });
    await openFeedHydrated(page);
    const video = card(page, withClip.title).locator('video');

    if (games[0]?.slug !== withClip.slug) {
      await expect(video).toHaveCount(0);
      expect(clipRequests).toEqual([]);
    }
    await showCard(page, withClip.title);

    await expect.poll(() => clipRequests).toEqual([withClip.previewVideoUrl]);
    await expect(video).toHaveCount(0);
    await expect(card(page, withClip.title).locator('img').first()).toBeVisible();
    await expect(page.locator('video')).toHaveCount(0);
  });

  test('a playing clip is muted and looped, and is gone once the Game starts', async ({ page }) => {
    const games = await swipeFeedGames();
    const withClip = games.find(({ slug }) => slug === videoWithFakeClip);
    if (!withClip) throw new Error(`${videoWithFakeClip} is not in the swipe feed`);
    await fakeGameHost(page);
    await page.route('**/*.mp4', () => new Promise<void>(() => undefined));
    await openFeedHydrated(page);
    await showCard(page, withClip.title);
    const video = card(page, withClip.title).locator('video');

    await expect(video).toHaveCount(1);
    expect(await video.evaluate((clip: HTMLVideoElement) => [clip.muted, clip.loop])).toEqual([
      true,
      true,
    ]);

    await play(page, withClip.title);
    await expect(page.locator('video')).toHaveCount(0);
  });

  test.describe('with reduced motion', () => {
    test.use({ reducedMotion: 'reduce' });

    test('shows the Thumbnail instead of the clip', async ({ page }) => {
      const games = await swipeFeedGames();
      const withClip = games.find(({ slug }) => slug === videoWithFakeClip);
      if (!withClip) throw new Error(`${videoWithFakeClip} is not in the swipe feed`);
      await fakeGameHost(page);
      await openFeedHydrated(page);
      await showCard(page, withClip.title);

      await expect(card(page, withClip.title).locator('img').first()).toBeVisible();
      await expect(page.locator('video')).toHaveCount(0);
    });
  });
});

test.describe('light and dark', () => {
  for (const [colorScheme, panel] of [
    ['light', 'rgb(255, 255, 255)'],
    ['dark', 'rgb(34, 29, 43)'],
  ] as const) {
    test(`the info card and the menu follow a ${colorScheme} device`, async ({ page }) => {
      const [first] = await swipeFeedGames();
      await page.emulateMedia({ colorScheme });
      await openFeedHydrated(page);

      await expect(infoCard(page, first.title)).toHaveCSS('background-color', panel);
      await expect(page.getByRole('navigation', { name: 'Main' })).toHaveCSS(
        'background-color',
        panel,
      );
      await expect(
        page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Swipe' }),
      ).toHaveAttribute('aria-current', 'page');
    });
  }
});

test('Play, the Menu button and the keys work from the keyboard, with one frame at most', async ({
  page,
}) => {
  const [first, second, third] = await swipeFeedGames();
  await fakeGameHost(page);
  await hintAlreadyShown(page);
  const frames = countGameFrames(page);
  await openFeedHydrated(page);

  await playButton(page, first.title).focus();
  await page.keyboard.press('Enter');

  await expect(gameFrame(page)).toHaveCount(1);
  await expect(menuButton(page)).toBeFocused();
  await expect(menuButton(page)).toHaveCSS('opacity', '1');

  await page.keyboard.press('Enter');
  await expect(keepPlaying(page, first.title)).toBeFocused();
  await expect(gameFrame(page)).toHaveCount(1);

  await page.keyboard.press('Enter');
  await expect(menuButton(page)).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(keepPlaying(page, first.title)).toBeVisible();

  await page.keyboard.press('ArrowDown');
  await expect(gameFrame(page)).toHaveCount(0);
  await expect(playButton(page, second?.title ?? '')).toBeInViewport();

  await play(page, second?.title ?? '');
  await page.keyboard.press('ArrowDown');

  await expect(gameFrame(page)).toHaveCount(0);
  await expect(playButton(page, third?.title ?? '')).toBeInViewport();
  expect(frames()).toBe(1);
});

test('a Play sends play_start, the last play_time on leaving, both from the Swipe feed, and shows in Keep playing', async ({
  page,
}) => {
  const [first] = await swipeFeedGames();
  await fakeGameHost(page);
  const sent = await recordPlayEvents(page);
  await openFeedHydrated(page);

  await play(page, first.title);
  await expect.poll(() => sent.map(({ type }) => type)).toEqual(['play_start']);
  await page.waitForTimeout(1_200);
  await page.keyboard.press('ArrowDown');

  await expect.poll(() => sent.map(({ type }) => type)).toEqual(['play_start', 'play_time']);
  const [start, time] = sent;
  expect(start).toEqual({
    type: 'play_start',
    gameSlug: first.slug,
    viewId: expect.stringMatching(/^[0-9a-f-]{36}$/),
    seq: 0,
    source: 'swipe',
  });
  expect(time).toMatchObject({
    type: 'play_time',
    gameSlug: first.slug,
    viewId: start?.viewId,
    seq: 1,
    source: 'swipe',
  });
  expect(time?.durationMs).toBeGreaterThanOrEqual(1_000);

  await page.goto('/');
  await expect(
    page.getByRole('region', { name: 'Keep playing' }).getByRole('link', { name: first.title }),
  ).toBeVisible();
});

test('playing the same card again after moving on starts a fresh view', async ({ page }) => {
  const [first] = await swipeFeedGames();
  await fakeGameHost(page);
  const sent = await recordPlayEvents(page);
  await openFeedHydrated(page);

  await play(page, first.title);
  await expect.poll(() => sent.filter(({ type }) => type === 'play_start').length).toBe(1);
  await page.keyboard.press('ArrowDown');
  await expect(gameFrame(page)).toHaveCount(0);
  await page.keyboard.press('ArrowUp');
  await expect(playButton(page, first.title)).toBeInViewport();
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

const gameRatedByThisTestOnly = 'find-the-frog-hidden-objects';

test.describe('card actions', () => {
  test.beforeEach(async ({ page }, testInfo) => {
    await fakeGameHost(page);
    await useFreshClientIp(page, testInfo, '100.64.79');
  });

  const actions = (page: Page, title: string) =>
    card(page, title).getByRole('group', { name: `Actions for ${title}` });
  const ratingButton = (page: Page, name: 'Like' | 'Dislike') =>
    page.getByRole('group', { name: 'Rate this game' }).getByRole('button', { name, exact: true });
  const heart = (page: Page) => page.getByRole('button', { name: /Favorites$/ });

  async function openCard(page: Page, slug?: string): Promise<SwipeGame> {
    const games = await swipeFeedGames();
    const game = slug ? games.find((listed) => listed.slug === slug) : games[0];
    if (!game) throw new Error(`${slug ?? 'No Game'} is not in the swipe feed`);
    await openFeedHydrated(page);
    await showCard(page, game.title);
    return game;
  }

  test('the info card holds the title, Category, Play and five actions, all on screen', async ({
    page,
  }) => {
    const first = await openCard(page);
    const buttons = actions(page, first.title).getByRole('button');

    await expect(buttons).toHaveCount(5);
    for (const button of await buttons.all()) await expect(button).toBeInViewport();
    await expect(card(page, first.title).getByRole('heading', { level: 2 })).toHaveText(
      first.title,
    );
    if (first.category) {
      await expect(infoCard(page, first.title)).toContainText(first.category.name);
    }
    await expect(playButton(page, first.title)).toBeInViewport();
  });

  test('signed in, Like on a card is the Rating the Game page shows', async ({ page, request }) => {
    await page.goto('/');
    await signInFromHeader(page, request, uniqueEmail('swipe-rater'));
    const game = await openCard(page, gameRatedByThisTestOnly);

    await ratingButton(page, 'Like').click();
    await expect(ratingButton(page, 'Like')).toHaveAttribute('aria-pressed', 'true');

    await page.goto(`/game/${game.slug}`);
    await expect(ratingButton(page, 'Like')).toHaveAttribute('aria-pressed', 'true');
  });

  test("a Guest's Like on a card waits on the device, as on the Game page", async ({ page }) => {
    const first = await openCard(page);

    await ratingButton(page, 'Like').click();
    await expect(ratingButton(page, 'Like')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByRole('status').filter({ hasText: 'so your vote counts' })).toBeVisible();

    await page.goto(`/game/${first.slug}`);
    await expect(ratingButton(page, 'Like')).toHaveAttribute('aria-pressed', 'true');
  });

  test('signed in, Favorite on a card adds the Game to the Library', async ({ page, request }) => {
    await page.goto('/');
    await signInFromHeader(page, request, uniqueEmail('swipe-saver'));
    const first = await openCard(page);

    await heart(page).click();
    await expect(heart(page)).toHaveAttribute('aria-pressed', 'true');

    await page.goto('/library?tab=favorites');
    await expect(page.getByRole('region', { name: 'Favorites' }).getByRole('listitem')).toHaveText([
      first.title,
    ]);
  });

  test("a Guest's Favorite on a card opens sign-in", async ({ page }) => {
    await openCard(page);

    await heart(page).click();

    await expect(
      page.getByRole('dialog').getByRole('heading', { name: 'What year were you born?' }),
    ).toBeVisible();
  });

  test('Report on a card sends a report and thanks the Player', async ({ page }) => {
    const sent: unknown[] = [];
    page.on('request', (request) => {
      if (request.method() === 'POST' && new URL(request.url()).pathname === '/v1/reports') {
        sent.push(request.postDataJSON());
      }
    });
    const first = await openCard(page);

    await page.getByRole('button', { name: 'Report a problem', exact: true }).click();
    const reasons = page.getByRole('group', { name: 'What’s wrong with this game?' });
    await expect(reasons).toBeInViewport();
    await reasons.getByRole('button', { name: 'It freezes or gets stuck' }).click();

    await expect(
      page.getByRole('status').filter({ hasText: 'Thanks for telling us' }),
    ).toBeVisible();
    await expect(page.getByText('Reported, thanks')).toBeVisible();
    expect(sent).toEqual([{ gameSlug: first.slug, reason: 'stuck' }]);
  });

  test("the card's title opens the Game page", async ({ page }) => {
    const first = await openCard(page);

    await card(page, first.title).getByRole('link', { name: first.title }).click();

    await expect(page).toHaveURL((url) => url.href.endsWith(`/game/${first.slug}`));
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(first.title);
  });

  test.describe('sharing on desktop', () => {
    test.skip(({ isMobile }) => isMobile, 'desktop copies the link; phones open the share sheet');
    test.beforeEach(({ context }) =>
      context.grantPermissions(['clipboard-read', 'clipboard-write']),
    );

    test('Share on a card copies a Challenge link', async ({ page }) => {
      await openCard(page);

      await page.getByRole('button', { name: 'Share this game' }).click();

      await expect(
        page.getByRole('status').filter({ hasText: 'Link copied' }).first(),
      ).toBeAttached();
      expect(await page.evaluate(() => navigator.clipboard.readText())).toMatch(
        /\/c\/[a-hjkmnp-z2-9]{8}$/,
      );
    });

    test('Share on a card copies the Game link when a Challenge link cannot be made', async ({
      page,
    }) => {
      await page.route('**/v1/challenges', (route) => route.fulfill({ status: 503 }));
      const first = await openCard(page);

      await page.getByRole('button', { name: 'Share this game' }).click();

      await expect(
        page.getByRole('status').filter({ hasText: 'Link copied' }).first(),
      ).toBeAttached();
      const copied = await page.evaluate(() => navigator.clipboard.readText());
      expect(copied.endsWith(`/game/${first.slug}`)).toBe(true);
    });
  });
});

const endCard = (page: Page) => card(page, 'That’s all for now');
const announcement = (page: Page) => page.getByRole('status').filter({ hasText: /^Game \d+ of/ });

async function playedOnThisDevice(page: Page, game: SwipeGame) {
  await page.addInitScript(([key, value]) => localStorage.setItem(key, value), [
    recentGamesKey,
    JSON.stringify([recentGame(game)]),
  ] as const);
}

test.describe('a finite session', () => {
  test.beforeEach(({ page }) => fakeGameHost(page));

  test('a Game played on this device comes last; the end card follows and Start again returns to the first', async ({
    page,
  }) => {
    const games = await swipeFeedGames();
    const [played, ...rest] = games;
    if (!played) throw new Error('No Game in the swipe feed');
    await playedOnThisDevice(page, played);
    const order = [...rest, played];

    await openFeedHydrated(page);

    await expect
      .poll(() => page.locator('article').evaluateAll((cards) => cards.map((c) => c.ariaLabel)))
      .toEqual([
        ...order.map(({ title }, index) => `Game ${index + 1} of ${order.length}: ${title}`),
        'That’s all for now',
      ]);
    const last = order.at(-1);
    await showCard(page, last?.title ?? '');
    await play(page, last?.title ?? '');
    await page.keyboard.press('ArrowDown');

    await expect(gameFrame(page)).toHaveCount(0);
    const choices = endCard(page).getByRole('link').or(endCard(page).getByRole('button'));
    await expect(choices).toHaveText(['Browse all games', 'Home', 'Start again']);
    await expect(endCard(page).getByRole('button', { name: 'Start again' })).toBeInViewport();
    await expect(page.locator('main').getByText(/\d+ seconds|loading more/i)).toHaveCount(0);

    await endCard(page).getByRole('button', { name: 'Start again' }).click();

    await expect(playButton(page, order[0]?.title ?? '')).toBeInViewport();
    await expect(gameFrame(page)).toHaveCount(0);
  });

  test('every card is labelled with its title and position', async ({ page }) => {
    const games = await swipeFeedGames();
    await openFeedHydrated(page);

    for (const [index, { title }] of games.entries()) {
      await expect(
        page.getByRole('article', {
          name: `Game ${index + 1} of ${games.length}: ${title}`,
          includeHidden: true,
        }),
      ).toHaveCount(1);
    }
  });

  test('arrow keys and Previous / Next move between cards and the live region announces each', async ({
    page,
  }) => {
    const [first, second] = await swipeFeedGames();
    await openFeedHydrated(page);
    await expect(playButton(page, first.title)).toBeInViewport();

    await page.keyboard.press('ArrowDown');
    await expect(playButton(page, second.title)).toBeInViewport();
    await expect(announcement(page)).toHaveText(
      `Game 2 of ${(await swipeFeedGames()).length}: ${second.title}`,
    );

    await page.keyboard.press('ArrowUp');
    await expect(playButton(page, first.title)).toBeInViewport();
    await expect(announcement(page)).toHaveText(new RegExp(`^Game 1 of \\d+: ${first.title}$`));

    const sides = page.getByRole('navigation', { name: 'Move through the games' });
    await sides.getByRole('button', { name: 'Next', exact: true }).focus();
    await page.keyboard.press('Enter');
    await expect(playButton(page, second.title)).toBeInViewport();
    await expect(announcement(page)).toHaveText(new RegExp(`^Game 2 of \\d+: ${second.title}$`));

    await sides.getByRole('button', { name: 'Previous', exact: true }).focus();
    await page.keyboard.press('Enter');
    await expect(playButton(page, first.title)).toBeInViewport();
    await expect(sides.getByRole('button', { name: 'Previous', exact: true })).toBeDisabled();
  });

  test.describe('on desktop', () => {
    test.skip(({ isMobile }) => isMobile, 'desktop mouse and side buttons');

    test('Previous / Next beside the column and the mouse wheel move between cards', async ({
      page,
    }) => {
      const [first, second] = await swipeFeedGames();
      await openFeedHydrated(page);

      await page.getByRole('button', { name: 'Next', exact: true }).click();
      await expect(playButton(page, second.title)).toBeInViewport();
      await page.getByRole('button', { name: 'Previous', exact: true }).click();
      await expect(playButton(page, first.title)).toBeInViewport();

      const spot = await pictureSpot(page);
      await page.mouse.move(spot.x, spot.y);
      await page.mouse.wheel(0, 120);
      await expect(playButton(page, second.title)).toBeInViewport();
    });

    test('the keys still move on while a Game runs, and focus never goes into its frame', async ({
      page,
    }) => {
      const [first, second] = await swipeFeedGames();
      await openFeedHydrated(page);
      await play(page, first.title);
      expect(await page.evaluate(() => document.activeElement?.tagName)).not.toBe('IFRAME');

      await page.keyboard.press('ArrowDown');

      await expect(gameFrame(page)).toHaveCount(0);
      await expect(playButton(page, second.title)).toBeInViewport();
      expect(await page.evaluate(() => document.activeElement?.tagName)).not.toBe('IFRAME');
    });

    test('the feed is a phone-width column on desktop', async ({ page }) => {
      await openFeedHydrated(page);
      const column = await page.locator('main ol').boundingBox();
      const viewport = page.viewportSize();

      expect(column && column.width <= 448).toBe(true);
      expect(
        column && viewport && Math.abs(column.x + column.width / 2 - viewport.width / 2) < 2,
      ).toBe(true);
    });
  });

  test.describe('with reduced motion', () => {
    test.use({ reducedMotion: 'reduce' });

    test('moving jumps instead of gliding', async ({ page }) => {
      const [, second] = await swipeFeedGames();
      await openFeedHydrated(page);
      await page.keyboard.press('ArrowDown');
      await expect(playButton(page, second.title)).toBeInViewport();

      const jump = await page.evaluate(() => {
        const list = document.querySelector('main ol');
        if (!(list instanceof HTMLElement)) return null;
        return {
          duration: getComputedStyle(list).transitionDuration,
          top: list.getBoundingClientRect().top,
          height: list.getBoundingClientRect().height,
        };
      });

      expect(jump?.duration).toBe('0s');
      expect(jump && jump.top + jump.height).toBeCloseTo(0, 0);
    });
  });

  test('axe finds no violations before Play, while a Game runs, back on the card, and on the end card', async ({
    page,
  }) => {
    const games = await swipeFeedGames();
    await hintAlreadyShown(page);
    const violations = async () =>
      (await new AxeBuilder({ page }).options({ iframes: false }).analyze()).violations.map(
        ({ id, nodes }) => `${id}: ${nodes.map(({ target }) => target.join(' ')).join(', ')}`,
      );
    await openFeedHydrated(page);
    await expect(playButton(page, games[0]?.title ?? '')).toBeInViewport();
    expect(await violations()).toEqual([]);

    await play(page, games[0]?.title ?? '');
    await expect(menuButton(page)).toHaveCSS('opacity', '0.4', { timeout: 3_000 });
    expect(await violations()).toEqual([]);

    await menuButton(page).click();
    await expect(keepPlaying(page, games[0]?.title ?? '')).toBeInViewport();
    expect(await violations()).toEqual([]);

    for (let step = 0; step < games.length; step += 1) await page.keyboard.press('ArrowDown');
    await expect(endCard(page).getByRole('button', { name: 'Start again' })).toBeInViewport();
    expect(await violations()).toEqual([]);
  });
});

test.describe('the links to the feed', () => {
  const homeBand = (page: Page) =>
    page.getByRole('main').getByRole('link', { name: /^Swipe through games/ });
  const headerLink = (page: Page, isMobile: boolean) =>
    page
      .getByRole('banner')
      .getByRole('link', { name: isMobile ? 'Swipe through games' : 'Swipe', exact: true });

  test('the home band opens the feed', async ({ page }) => {
    await page.route(gameHosts, (route) => route.abort());
    await page.goto('/');

    await expect(homeBand(page)).toHaveAttribute('href', '/swipe');
    await homeBand(page).click();

    await expect(page).toHaveURL('/swipe');
    await expect(page.getByRole('article').first()).toBeVisible();
  });

  test('the site menu opens the feed', async ({ page, isMobile }) => {
    await page.route(gameHosts, (route) => route.abort());
    await page.goto('/browse');

    await expect(headerLink(page, isMobile)).toHaveAttribute('href', '/swipe');
    await headerLink(page, isMobile).click();

    await expect(page).toHaveURL('/swipe');
    await expect(page.getByRole('article').first()).toBeVisible();
  });

  for (const path of ['/', '/game/golf-orbit']) {
    test(`${path} never requests the feed or its code, not even on hover`, async ({
      page,
      isMobile,
    }) => {
      await page.route(gameHosts, (route) => route.abort());
      const requested: string[] = [];
      page.on('request', (request) => requested.push(new URL(request.url()).pathname));
      await page.goto(path, { waitUntil: 'networkidle' });
      if (path === '/') {
        await homeBand(page).hover();
        if (!isMobile) await headerLink(page, isMobile).hover();
        await page.waitForLoadState('networkidle');
      }

      expect(requested.length).toBeGreaterThan(0);
      expect(requested.filter((url) => /swipe/.test(url))).toEqual([]);
    });
  }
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
