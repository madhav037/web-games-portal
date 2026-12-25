import { isDeepStrictEqual } from 'node:util';
import AxeBuilder from '@axe-core/playwright';
import { type APIRequestContext, expect, type Page, test } from '@playwright/test';
import { adminAnalyticsMarker } from '../components/admin/analytics/admin-analytics-marker';
import { codeFor, grantAdmin, signInAsAdmin } from './admin-steps';
import { blockGameHosts } from './block-game-hosts';
import { clearRedisKeys } from './clear-redis-keys';
import { fakeGa4, settle } from './fake-ga4';
import { holdFirstAnswer } from './held-answer';
import { runSql } from './run-sql';
import { comparable, signedInCookie } from './same-html';
import { signInFromHeader, uniqueEmail, useFreshClientIp } from './sign-in-steps';

const hiddenSlug = 'word-finder';
const textSlug = 'nuts-puzzle-sort-by-color';
const ownDescription = 'Sort the nuts onto matching bolts, one colour per bolt.';
const sameScreenSlug = 'golf-orbit';
const swipeSlug = 'mahjong-lines';
const suggestedSlug = 'master-chess';
const lateAnswerSlug = 'tower-of-tiles';
const conflictSlug = 'penalty-heroes';
const slowTextSlug = 'turbo-lanes';
const returnedSlug = 'solitaire-the-collection';

async function openSetUp(page: Page, request: APIRequestContext): Promise<string> {
  const email = uniqueEmail('admin');
  await page.goto('/');
  await signInFromHeader(page, request, email);
  grantAdmin(email);
  await page.goto('/admin');
  await expect(page.getByRole('heading', { name: 'Set up two-factor sign-in' })).toBeVisible();
  return ((await page.getByText(/^[A-Z2-7]{4}( [A-Z2-7]{4})+$/).textContent()) ?? '').replace(
    / /g,
    '',
  );
}

async function turnOnTwoFactor(page: Page, key: string) {
  await page.getByLabel('Type the six-digit code the app shows').fill(codeFor(key));
  await page.getByRole('button', { name: 'Turn on two-factor' }).click();
  await expect(page).toHaveURL(/\/admin\/(games|reports)$/);
  await page.goto('/admin/games');
  await expect(page.getByRole('heading', { name: 'Games' })).toBeVisible();
}

async function pickHref(page: Page): Promise<string | null> {
  await page.goto('/');
  return page
    .getByRole('region', { name: 'Today’s pick' })
    .getByRole('link', { name: /^Play / })
    .first()
    .getAttribute('href');
}

async function featuredOnHome(page: Page, slug: string): Promise<boolean> {
  const href = `/game/${slug}`;
  if ((await pickHref(page)) === href) return true;
  return (await page.locator(`section[aria-labelledby="our-picks"] a[href="${href}"]`).count()) > 0;
}

async function gamePageText(page: Page, slug: string): Promise<[string, boolean]> {
  await page.goto(`/game/${slug}`);
  const meta = await page.locator('meta[name="description"]').getAttribute('content');
  const shown = await page.locator('main').getByText(ownDescription, { exact: true }).count();
  return [meta ?? '', shown > 0];
}

async function linksTo(page: Page, path: string, slug: string): Promise<number> {
  await page.goto(path);
  return page.locator(`main a[href="/game/${slug}"]`).count();
}

test.beforeEach(async ({ page }, testInfo) => {
  await blockGameHosts({ page });
  await useFreshClientIp(page, testInfo, '198.51.100');
});

test('a Guest or a Player who opens /admin sees the not-found page', async ({ page, request }) => {
  await page.goto('/admin');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Wrong turn');
  await expect(page).toHaveTitle(/^Page not found: /);
  await expect(page.getByRole('banner').getByRole('link', { name: 'Library' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Sign out' })).toHaveCount(0);

  await page.goto('/');
  await signInFromHeader(page, request, uniqueEmail('player'));
  await page.goto('/admin/games');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Wrong turn');
  await expect(page.getByRole('heading', { name: 'Games' })).toHaveCount(0);
  await expect(page).toHaveTitle(/^Page not found: /);
});

test('admin pages tell search engines to stay out', async ({ page }) => {
  for (const path of [
    '/admin/games',
    '/admin/games/golf-orbit',
    '/admin/reports',
    '/admin/chat-reports',
    '/admin/second-factor',
  ]) {
    await page.goto(path);
    await expect(page.locator('meta[name="robots"][content="noindex, nofollow"]')).toHaveCount(1);
  }
});

test('an admin locked out by too many codes can type a new one once the wait is over', async ({
  page,
  request,
}) => {
  const key = await openSetUp(page, request);
  const code = page.getByLabel('Type the six-digit code the app shows');
  const turnOn = page.getByRole('button', { name: 'Turn on two-factor' });
  for (let attempt = 0; attempt < 5; attempt++) {
    await code.fill(attempt % 2 === 0 ? '000000' : '111111');
    await turnOn.click();
    await expect(page.getByText("That code didn't work")).toBeVisible();
  }
  await code.fill('222222');
  await turnOn.click();
  await expect(page.getByText('Too many tries, wait a few minutes.')).toBeVisible();

  clearRedisKeys('rate:admin-second-factor:*');

  await turnOnTwoFactor(page, key);
});

test('an admin sets up two-factor, hides a Game and shows it again', async ({ page, request }) => {
  const key = await openSetUp(page, request);
  await expect(page.getByRole('link', { name: 'On this phone: open the app' })).toHaveAttribute(
    'href',
    /^otpauth:\/\/totp\/[^:]+:admin\?secret=/,
  );
  await page.getByLabel('Type the six-digit code the app shows').fill('000000');
  await page.getByRole('button', { name: 'Turn on two-factor' }).click();
  await expect(page.getByText("That code didn't work")).toBeVisible();
  await turnOnTwoFactor(page, key);

  await page
    .getByRole('navigation', { name: 'Admin' })
    .getByRole('link', { name: 'Games' })
    .click();
  await expect(page.getByRole('heading', { name: 'Games' })).toBeVisible();
  await page.getByRole('searchbox', { name: 'Search by title or slug' }).fill(hiddenSlug);
  await page.getByRole('link', { name: 'Word Finder' }).click();
  await expect(page).toHaveURL(`/admin/games/${hiddenSlug}`);

  await page.getByRole('button', { name: 'Hide…' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Hide Word Finder' }).click();
  await expect(page.getByText('Hidden by an admin')).toBeVisible();

  await expect.poll(() => linksTo(page, '/', hiddenSlug), { timeout: 30_000 }).toBe(0);
  await expect.poll(() => linksTo(page, '/search?q=word', hiddenSlug), { timeout: 30_000 }).toBe(0);

  await page.goto(`/admin/games/${hiddenSlug}`);
  await page.getByRole('button', { name: 'Show again' }).click();
  await expect(page.getByRole('button', { name: 'Hide…' })).toBeVisible();
  await expect
    .poll(() => linksTo(page, '/search?q=word', hiddenSlug), { timeout: 30_000 })
    .toBeGreaterThan(0);
  await expect.poll(() => linksTo(page, '/', hiddenSlug), { timeout: 30_000 }).toBeGreaterThan(0);
});

test('an admin features a Game on the home page and takes it out again', async ({
  page,
  request,
}) => {
  const pickBefore = await pickHref(page);
  const slug = pickBefore === '/game/master-chess' ? 'tile-valley' : 'master-chess';
  await turnOnTwoFactor(page, await openSetUp(page, request));

  await page.getByRole('button', { name: 'Featured', exact: true }).click();
  await expect(page.getByText('No Games match')).toBeVisible();

  await page.goto(`/admin/games/${slug}`);
  const featured = page.getByRole('switch', { name: 'Featured' });
  await expect(featured).toHaveAttribute('aria-checked', 'false');
  await featured.click();
  await expect(featured).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByText('Saved. Players see it within minutes.')).toBeVisible();

  await page.goto('/admin/games');
  await page.getByRole('button', { name: 'Featured', exact: true }).click();
  await expect(page.locator('main tbody a')).toHaveAttribute('href', `/admin/games/${slug}`);

  await expect.poll(() => featuredOnHome(page, slug), { timeout: 30_000 }).toBe(true);

  await page.goto(`/admin/games/${slug}`);
  await page.getByRole('switch', { name: 'Featured' }).click();
  await expect(page.getByRole('switch', { name: 'Featured' })).toHaveAttribute(
    'aria-checked',
    'false',
  );
  await expect.poll(() => featuredOnHome(page, slug), { timeout: 30_000 }).toBe(false);
  await expect.poll(() => pickHref(page), { timeout: 30_000 }).toBe(pickBefore);
});

test('a report from a Game page shows in the queue until it is marked resolved', async ({
  page,
  request,
}) => {
  await page.goto('/game/mahjong-lines');
  await page.getByRole('button', { name: 'Report a problem', exact: true }).click();
  await page
    .getByRole('group', { name: 'What’s wrong with this game?' })
    .getByRole('button', { name: 'It isn’t suitable for everyone' })
    .click();
  await expect(page.getByText('Reported, thanks')).toBeVisible();

  await signInAsAdmin(page, request);

  await expect(page).toHaveURL('/admin/reports');
  await expect(page.getByRole('heading', { name: 'Reports' })).toBeVisible();
  const row = page.getByRole('row').filter({ hasText: 'Mahjong Lines' });
  await expect(row.getByRole('list', { name: 'Open reports' })).toContainText('Not family-safe');
  await expect(row.getByRole('link', { name: 'Mahjong Lines' })).toHaveAttribute(
    'href',
    '/admin/games/mahjong-lines',
  );

  await row.getByRole('button', { name: 'Mark resolved: Mahjong Lines' }).click();
  await expect(page.getByRole('status')).toHaveText(
    'Mahjong Lines resolved. A new report brings it back.',
  );
  await expect(row).toHaveCount(0);

  const resolveButtons = page.getByRole('button', { name: /^Mark resolved/ });
  while ((await resolveButtons.count()) > 0) {
    const before = await resolveButtons.count();
    await resolveButtons.first().click();
    await expect(resolveButtons).toHaveCount(before - 1);
  }
  await expect(page.getByText('No open reports')).toBeVisible();

  await page.goto('/admin');
  await expect(page).toHaveURL('/admin/games');
});

test("an admin writes our own description, and clearing it brings the Feed's back", async ({
  page,
  request,
}) => {
  const [feedMeta] = await gamePageText(page, textSlug);
  await turnOnTwoFactor(page, await openSetUp(page, request));
  await page.goto(`/admin/games/${textSlug}`);
  await page
    .getByRole('textbox', { name: 'Description Ours (Players see this)' })
    .fill(ownDescription);
  await page.getByRole('button', { name: 'Save text' }).click();
  await expect(page.getByText('Saved. Players see it within minutes.')).toBeVisible();
  await expect
    .poll(() => gamePageText(page, textSlug), { timeout: 30_000 })
    .toEqual([ownDescription, true]);

  await page.goto(`/admin/games/${textSlug}`);
  await page.getByRole('button', { name: 'Clear our text…' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Clear our text' }).click();
  await expect(
    page.getByRole('textbox', { name: 'Description Ours (Players see this)' }),
  ).toHaveValue('');
  await expect
    .poll(() => gamePageText(page, textSlug), { timeout: 30_000 })
    .toEqual([feedMeta, false]);
});

test('a text save that answers after a Hide does not bring the old status back', async ({
  page,
  request,
}) => {
  await turnOnTwoFactor(page, await openSetUp(page, request));
  await page.goto(`/admin/games/${lateAnswerSlug}`);
  const textSave = await holdFirstAnswer(page, `**/v1/admin/games/${lateAnswerSlug}/text`);
  await page
    .getByRole('textbox', { name: 'Description Ours (Players see this)' })
    .fill(ownDescription);
  await page.getByRole('button', { name: 'Save text' }).click();
  await textSave.asked;

  await page.getByRole('button', { name: 'Hide…' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Hide Tower of Tiles' }).click();
  await expect(page.getByText('Hidden by an admin')).toBeVisible();

  await textSave.answer();
  await expect(page.getByText('Saved. Players see it within minutes.')).toBeVisible();
  await expect(page.getByText('Hidden by an admin')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Show again' })).toBeVisible();

  await page.getByRole('button', { name: 'Show again' }).click();
  await expect(page.getByRole('button', { name: 'Hide…' })).toBeVisible();
  await page.getByRole('button', { name: 'Clear our text…' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Clear our text' }).click();
  await expect(
    page.getByRole('textbox', { name: 'Description Ours (Players see this)' }),
  ).toHaveValue('');
});

test('words typed while a text save is on its way stay in the box', async ({ page, request }) => {
  await turnOnTwoFactor(page, await openSetUp(page, request));
  await page.goto(`/admin/games/${slowTextSlug}`);
  const description = page.getByRole('textbox', { name: 'Description Ours (Players see this)' });
  const textSave = await holdFirstAnswer(page, `**/v1/admin/games/${slowTextSlug}/text`);
  await description.fill(ownDescription);
  await page.getByRole('button', { name: 'Save text' }).click();
  await textSave.asked;
  await description.pressSequentially(' Mind the red ones.');

  await textSave.answer();
  await expect(page.getByText('Saved. Players see it within minutes.')).toBeVisible();
  await expect(description).toHaveValue(`${ownDescription} Mind the red ones.`);

  await page.getByRole('button', { name: 'Clear our text…' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Clear our text' }).click();
  await expect(description).toHaveValue('');
});

test('text saved over a Game another tab changed is refused, stays in the box and saves on the next try', async ({
  page,
  request,
}) => {
  await turnOnTwoFactor(page, await openSetUp(page, request));
  await page.goto(`/admin/games/${slowTextSlug}`);
  const box = (tab: Page) =>
    tab.getByRole('textbox', { name: 'Description Ours (Players see this)' });
  await expect(box(page)).toBeVisible();
  const otherTab = await page.context().newPage();
  await otherTab.goto(`/admin/games/${slowTextSlug}`);
  await box(otherTab).fill('Their words');
  await otherTab.getByRole('button', { name: 'Save text' }).click();
  await expect(otherTab.getByText('Saved. Players see it within minutes.')).toBeVisible();
  await otherTab.close();

  await box(page).fill(ownDescription);
  await page.getByRole('button', { name: 'Save text' }).click();
  await expect(page.getByRole('main').getByRole('alert')).toContainText(
    'This Game changed after you opened it',
  );
  await expect(box(page)).toHaveValue(ownDescription);

  await page.getByRole('button', { name: 'Save text' }).click();
  await expect(page.getByText('Saved. Players see it within minutes.')).toBeVisible();
  await page.getByRole('button', { name: 'Clear our text…' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Clear our text' }).click();
  await expect(box(page)).toHaveValue('');
});

test('a broken Game that came back waits under Fixed? Check it until an admin checks it', async ({
  page,
  request,
}) => {
  test.setTimeout(120_000);
  runSql(`UPDATE games SET status = 'broken', hidden_reason = NULL, hidden_while_broken = true
    WHERE slug = '${returnedSlug}'`);
  await turnOnTwoFactor(page, await openSetUp(page, request));
  await page
    .getByRole('main')
    .getByRole('button', { name: 'Fixed? Check it', exact: true })
    .click();
  const row = page.getByRole('row').filter({ hasText: returnedSlug });
  await expect(row).toBeVisible();
  await expect(page.getByRole('row').filter({ hasText: sameScreenSlug })).toHaveCount(0);

  await row.getByRole('link').click();
  await page.getByRole('button', { name: 'Check it and show it' }).click();
  await expect(page.getByText('The health check decides when')).toBeVisible();

  await expect(async () => {
    await page.reload();
    await expect(page.getByText('Active', { exact: true })).toBeVisible({ timeout: 3_000 });
  }).toPass({ timeout: 60_000 });
});

test('a Feature refused because another tab hid the Game shows the Game as it now is', async ({
  page,
  request,
}) => {
  await turnOnTwoFactor(page, await openSetUp(page, request));
  await page.goto(`/admin/games/${conflictSlug}`);
  const featured = page.getByRole('switch', { name: 'Featured' });
  await expect(featured).toHaveAttribute('aria-checked', 'false');

  const otherTab = await page.context().newPage();
  await otherTab.goto(`/admin/games/${conflictSlug}`);
  await otherTab.getByRole('button', { name: 'Hide…' }).click();
  await otherTab.getByRole('dialog').getByRole('button', { name: 'Hide Penalty Heroes' }).click();
  await expect(otherTab.getByText('Hidden by an admin')).toBeVisible();
  await otherTab.close();

  await featured.click();
  await expect(page.getByText('Only active Games can be featured.').first()).toBeVisible();
  await expect(page.getByText('Hidden by an admin')).toBeVisible();
  await expect(featured).toBeDisabled();

  await page.getByRole('button', { name: 'Show again' }).click();
  await expect(page.getByRole('button', { name: 'Hide…' })).toBeVisible();
});

test('an admin marks a Game Same-screen 2-player and unmarks it', async ({ page, request }) => {
  await turnOnTwoFactor(page, await openSetUp(page, request));
  await page.goto(`/admin/games/${sameScreenSlug}`);
  const sameScreen = page.getByRole('switch', { name: 'Same-screen 2-player' });
  await expect(sameScreen).toHaveAttribute('aria-checked', 'false');

  await sameScreen.click();
  await expect(sameScreen).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByText('Saved. Players see it within minutes.')).toBeVisible();
  await expect
    .poll(() => linksTo(page, '/two-player', sameScreenSlug), { timeout: 30_000 })
    .toBeGreaterThan(0);

  await page.goto(`/admin/games/${sameScreenSlug}`);
  await sameScreen.click();
  await expect(sameScreen).toHaveAttribute('aria-checked', 'false');
  await expect
    .poll(() => linksTo(page, '/two-player', sameScreenSlug), { timeout: 30_000 })
    .toBe(0);
});

test('an admin approves a Game for the swipe feed and turns it down', async ({ page, request }) => {
  await turnOnTwoFactor(page, await openSetUp(page, request));
  const inSwipeFeed = page.getByRole('button', { name: 'In swipe feed' });
  const swipeMarker = page
    .getByRole('row', { name: new RegExp(swipeSlug) })
    .getByTitle('In swipe feed');

  await page.goto(`/admin/games/${sameScreenSlug}`);
  await page.getByRole('button', { name: 'Approve' }).click();
  await expect(page.getByText(/swipe feed shows only Games that play on phones/)).toBeVisible();

  await page.goto(`/admin/games/${swipeSlug}`);
  await page.getByRole('button', { name: 'Approve' }).click();
  await expect(page.getByText('In swipe feed', { exact: true })).toBeVisible();
  await expect(page.getByText('Saved. Players see it within minutes.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Approve' })).toHaveCount(0);

  await page.goto('/admin/games');
  await inSwipeFeed.click();
  await expect(inSwipeFeed).toHaveAttribute('aria-pressed', 'true');
  await expect(swipeMarker).toHaveText('In feed');

  await page.goto(`/admin/games/${swipeSlug}`);
  await page.getByRole('button', { name: 'Turn down' }).click();
  await expect(page.getByText('Turned down', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Turn down' })).toHaveCount(0);

  await page.goto('/admin/games');
  await page.getByRole('searchbox').fill(swipeSlug);
  await expect(page.getByRole('row', { name: new RegExp(swipeSlug) })).toBeVisible();
  await expect(swipeMarker).toHaveCount(0);
});

test('the Turned down filter lists a turned-down Game with its reason until it is reset', async ({
  page,
  request,
}) => {
  await turnOnTwoFactor(page, await openSetUp(page, request));
  const turnedDown = page.getByRole('button', { name: 'Turned down' });
  const row = page.getByRole('row', { name: new RegExp(swipeSlug) });
  const verdictPath = `/v1/admin/games/${swipeSlug}/swipe-feed`;
  const headers = { origin: new URL(page.url()).origin };

  const declined = await page.request.delete(`${verdictPath}?reason=hold-or-aim`, { headers });
  expect(declined.status()).toBe(200);
  await page.reload();
  await turnedDown.click();
  await expect(turnedDown).toHaveAttribute('aria-pressed', 'true');
  await expect(row).toContainText('Turned down: Needs holding or aiming');
  await expect(page.getByRole('row', { name: /sudoku-online/ })).toHaveCount(0);

  const reset = await page.request.post(`${verdictPath}/reset`, { headers });
  expect(reset.status()).toBe(200);
  await page.reload();
  await turnedDown.click();
  await expect(page.getByText(/^No Games match/)).toBeVisible();
  await expect(row).toHaveCount(0);
});

test('the Swipe: suggested filter lists a suggested Game with its reasons', async ({
  page,
  request,
}) => {
  await turnOnTwoFactor(page, await openSetUp(page, request));
  const suggested = page.getByRole('button', { name: 'Swipe: suggested' });
  const row = page.getByRole('row', { name: new RegExp(suggestedSlug) });

  await page.goto('/admin/games');
  await suggested.click();
  await expect(suggested).toHaveAttribute('aria-pressed', 'true');
  await expect(row.getByTitle('Swipe: suggested')).toHaveText('Review');
  await expect(page.getByRole('row', { name: /sudoku-online/ })).toHaveCount(0);

  await row.getByRole('link').click();
  await expect(page.getByText('Suggested, not reviewed')).toBeVisible();
  await expect(
    page.getByRole('list', { name: 'Swipe feed checks' }).getByRole('listitem'),
  ).toHaveText([
    'Passed: Plays on phones',
    'Passed: Portrait or landscape',
    'Passed: No swipe, drag, joystick or keyboard words',
    'Passed: How to play says “tap”',
  ]);
  await expect(page.getByText('Review rank 2 of 5', { exact: true })).toBeVisible();
});

test('public pages are the same HTML with an admin signed in and signed out', async ({
  playwright,
  baseURL,
}) => {
  const site = baseURL ?? 'http://localhost:3000';
  const signedIn = await playwright.request.newContext({ baseURL: site });
  const signedOut = await playwright.request.newContext({ baseURL: site });
  const email = uniqueEmail('html-admin');
  const cookie = await signedInCookie(signedIn, site, email);
  grantAdmin(email);
  const headers = { cookie, origin: site };
  const setup = await signedIn.post('/v1/admin/second-factor/setup', { headers });
  const { key } = ((await setup.json()) as { data: { key: string } }).data;
  const enabled = await signedIn.post('/v1/admin/second-factor/enable', {
    headers,
    data: { code: codeFor(key) },
  });
  expect(enabled.status()).toBe(200);

  for (const path of ['/', '/game/golf-orbit', '/browse']) {
    await signedOut.get(path);
    await expect
      .poll(
        async () => {
          const without = await (await signedOut.get(path)).text();
          const withCookie = await (await signedIn.get(path, { headers: { cookie } })).text();
          return isDeepStrictEqual(comparable(withCookie), comparable(without));
        },
        { message: `${path} differs with an admin signed in`, timeout: 30_000 },
      )
      .toBe(true);
  }
  await signedIn.dispose();
  await signedOut.dispose();
});

test('no admin code reaches a public page', async ({ page, request }) => {
  for (const path of ['/', '/game/golf-orbit', '/browse']) {
    await page.goto(path);
    const scripts = await page
      .locator('script[src]')
      .evaluateAll((tags) => tags.map((tag) => tag.getAttribute('src') ?? ''));
    for (const src of scripts) {
      const code = await (await request.get(src)).text();
      expect(code, `${path} loads ${src}`).not.toContain('Set up two-factor sign-in');
      expect(code, `${path} loads ${src}`).not.toContain('/v1/admin/');
    }
  }
});

const dayAgo = (days: number) =>
  new Date(Date.now() - days * 24 * 60 * 60 * 1000).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  });

async function analyticsRange(page: Page, days: number, seeded: [number, string, string][]) {
  await expect(page).toHaveURL(
    days === 7 ? /\/admin\/analytics(\?days=7)?$/ : `/admin/analytics?days=${days}`,
  );
  const range = page.getByRole('navigation', { name: 'Range' });
  await expect(range.getByRole('link', { name: `${days} days` })).toHaveAttribute(
    'aria-current',
    'page',
  );
  const card = page.getByRole('region', { name: 'Plays and minutes played' });
  await card.getByText('Show table').click();
  const rows = card.getByRole('table').locator('tbody tr');
  await expect(rows).toHaveCount(days);
  for (const [ago, plays, minutes] of seeded) {
    await expect(rows.filter({ hasText: new RegExp(`^${dayAgo(ago)}`) })).toHaveText(
      new RegExp(`${plays}\\s*${minutes}$`),
    );
  }
  const column = async (index: number) =>
    (await rows.locator(`td:nth-of-type(${index})`).allTextContents())
      .map((text) => Number(text.replace(/,/g, '')) || 0)
      .reduce((sum, value) => sum + value, 0)
      .toLocaleString('en-US');
  const totals = page.getByRole('region', { name: 'Totals for the range' });
  const total = (label: string) =>
    totals.locator('div', { has: page.getByRole('term').getByText(label, { exact: true }) });
  await expect(total('Plays')).toContainText(await column(1));
  await expect(total('Minutes played')).toContainText(await column(2));
}

test('an admin opens Analytics from the menu, sees the seeded Plays and minutes, and switches to 30 and 90 days', async ({
  page,
  request,
}) => {
  runSql(`
    INSERT INTO site_stats_daily (date, plays, minutes)
    SELECT (now() AT TIME ZONE 'UTC')::date - ago, plays, minutes
    FROM (VALUES (3, 1234, 5678), (20, 2000, 3000), (60, 40000, 50000)) AS seeded (ago, plays, minutes)
    ON CONFLICT (date) DO UPDATE SET plays = EXCLUDED.plays, minutes = EXCLUDED.minutes`);
  await signInAsAdmin(page, request);
  const analyticsLoaded = page.waitForResponse(
    async (response) =>
      response.request().resourceType() === 'script' &&
      (await response.text()).includes(adminAnalyticsMarker),
  );

  await page
    .getByRole('navigation', { name: 'Admin' })
    .getByRole('link', { name: 'Analytics' })
    .click();

  await analyticsLoaded;
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Analytics');
  await analyticsRange(page, 7, [[3, '1,234', '5,678']]);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.setViewportSize({ width: 390, height: 844 });
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

  const range = page.getByRole('navigation', { name: 'Range' });
  await range.getByRole('link', { name: '30 days' }).click();
  await analyticsRange(page, 30, [
    [3, '1,234', '5,678'],
    [20, '2,000', '3,000'],
  ]);

  await range.getByRole('link', { name: '90 days' }).click();
  await analyticsRange(page, 90, [
    [3, '1,234', '5,678'],
    [20, '2,000', '3,000'],
    [60, '40,000', '50,000'],
  ]);
});

test('an admin sees the top Games and the Games with Plays but few minutes, and opens one', async ({
  page,
  request,
}) => {
  runSql(`
    INSERT INTO game_stats_daily (game_id, date, plays, minutes)
    SELECT g.id, (now() AT TIME ZONE 'UTC')::date - 3, seeded.plays, seeded.minutes
    FROM (VALUES ('golf-orbit', 9000000, 27000000), ('solitaire-the-collection', 8000000, 1000))
      AS seeded (slug, plays, minutes)
    JOIN games g ON g.slug = seeded.slug
    ON CONFLICT (game_id, date) DO UPDATE SET plays = EXCLUDED.plays, minutes = EXCLUDED.minutes`);
  try {
    clearRedisKeys('admin-analytics:games:*');
    await signInAsAdmin(page, request);
    await page.goto('/admin/analytics');

    const firstRow = (name: string) =>
      page.getByRole('table', { name }).locator('tbody tr').first();
    await expect(firstRow('Top Games')).toContainText(
      /^Golf Orbit\s*Active\s*9,000,\d{3}\s*27,000,\d{3}\s*3\.00$/,
    );
    await expect(firstRow('Games with Plays but few minutes')).toContainText(
      /^Solitaire The Collection\s*Active\s*8,000,\d{3}\s*1,\d{3}\s*0\.00$/,
    );
    await expect(
      page
        .getByRole('table', { name: 'Top Games' })
        .getByRole('link', { name: 'Solitaire The Collection' }),
    ).toBeVisible();

    await firstRow('Games with Plays but few minutes').getByRole('link').click();
    await expect(page).toHaveURL('/admin/games/solitaire-the-collection');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Solitaire The Collection');
  } finally {
    runSql(`
      DELETE FROM game_stats_daily
      WHERE date = (now() AT TIME ZONE 'UTC')::date - 3
        AND game_id IN (SELECT id FROM games WHERE slug IN ('golf-orbit', 'solitaire-the-collection'))`);
    clearRedisKeys('admin-analytics:games:*');
  }
});

test('an admin sees the seeded new Accounts, Likes and Dislikes in their charts, table and totals', async ({
  page,
  request,
}) => {
  runSql(`
    INSERT INTO site_stats_daily (date, new_accounts, likes, dislikes)
    SELECT (now() AT TIME ZONE 'UTC')::date - ago, new_accounts, likes, dislikes
    FROM (VALUES (4, 4321, 765, 98), (5, 1001, 2002, 3003)) AS seeded (ago, new_accounts, likes, dislikes)
    ON CONFLICT (date) DO UPDATE SET new_accounts = EXCLUDED.new_accounts,
      likes = EXCLUDED.likes, dislikes = EXCLUDED.dislikes`);
  await signInAsAdmin(page, request);
  await page.goto('/admin/analytics');

  const card = page.getByRole('region', { name: 'New Accounts and Ratings' });
  await card.getByText('Show table').click();
  const rows = card.getByRole('table').locator('tbody tr');
  await expect(rows).toHaveCount(7);
  await expect(rows.filter({ hasText: new RegExp(`^${dayAgo(4)}`) })).toHaveText(
    /4,321\s*765\s*98$/,
  );
  await expect(rows.filter({ hasText: new RegExp(`^${dayAgo(5)}`) })).toHaveText(
    /1,001\s*2,002\s*3,003$/,
  );
  const totals = page.getByRole('region', { name: 'Totals for the range' });
  for (const [index, label] of ['New Accounts', 'Likes', 'Dislikes'].entries()) {
    const sum = (await rows.locator(`td:nth-of-type(${index + 1})`).allTextContents())
      .map((text) => Number(text.replace(/,/g, '')) || 0)
      .reduce((total, value) => total + value, 0)
      .toLocaleString('en-US');
    await expect(
      card.getByRole('figure').filter({ has: page.getByText(label, { exact: true }) }),
    ).toContainText(sum);
    await expect(
      totals.locator('div', { has: page.getByRole('term').getByText(label, { exact: true }) }),
    ).toContainText(sum);
  }
});

test('an admin sees the seeded rooms created, messages sent and Voice use in their charts and table', async ({
  page,
  request,
}) => {
  runSql(`
    INSERT INTO site_stats_daily (date, rooms_created, messages_sent, voice_joins, voice_minutes)
    VALUES ((now() AT TIME ZONE 'UTC')::date - 4, 12, 3456, 7, 89)
    ON CONFLICT (date) DO UPDATE SET rooms_created = EXCLUDED.rooms_created,
      messages_sent = EXCLUDED.messages_sent, voice_joins = EXCLUDED.voice_joins,
      voice_minutes = EXCLUDED.voice_minutes`);
  await signInAsAdmin(page, request);

  await page.goto('/admin/analytics');

  const rooms = page.getByRole('region', { name: 'Rooms, messages and Voice' });
  for (const label of ['Rooms created', 'Messages sent', 'Voice joins', 'Voice minutes']) {
    await expect(rooms.getByRole('figure').filter({ hasText: label })).toBeVisible();
  }
  await rooms.getByText('Show table').click();
  const rows = rooms.getByRole('table').locator('tbody tr');
  await expect(rows.filter({ hasText: new RegExp(`^${dayAgo(4)}`) })).toHaveText(
    /12\s*3,456\s*7\s*89$/,
  );
  const voiceMinutes = (await rows.locator('td:nth-of-type(4)').allTextContents())
    .reduce((sum, text) => sum + (Number(text.replace(/,/g, '')) || 0), 0)
    .toLocaleString('en-US');
  await expect(
    page
      .getByRole('region', { name: 'Totals for the range' })
      .locator('div', { has: page.getByRole('term').getByText('Voice minutes') }),
  ).toContainText(voiceMinutes);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});

test('an admin sees the seeded Swipe feed Plays and minutes beside the site total', async ({
  page,
  request,
}) => {
  runSql(`
    INSERT INTO site_stats_daily (date, plays, minutes, swipe_plays, swipe_minutes)
    VALUES ((now() AT TIME ZONE 'UTC')::date - 2, 9000, 18000, 3456, 7890)
    ON CONFLICT (date) DO UPDATE SET plays = EXCLUDED.plays, minutes = EXCLUDED.minutes,
      swipe_plays = EXCLUDED.swipe_plays, swipe_minutes = EXCLUDED.swipe_minutes`);
  await signInAsAdmin(page, request);

  await page.goto('/admin/analytics');

  const swipe = page.getByRole('region', { name: 'Swipe feed' });
  await expect(swipe.getByRole('figure', { name: /^Swipe feed Plays beside/ })).toBeVisible();
  await swipe.getByText('Show table').click();
  await expect(
    swipe
      .getByRole('table')
      .locator('tbody tr')
      .filter({ hasText: new RegExp(`^${dayAgo(2)}`) }),
  ).toHaveText(/3,456\s*9,000\s*7,890\s*18,000$/);
  const totals = page.getByRole('region', { name: 'Totals for the range' });
  await expect(
    totals.locator('div', {
      has: page.getByRole('term').getByText('Swipe feed Plays', { exact: true }),
    }),
  ).toContainText(/\d/);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});

test('when Reports waiting fails to load, its own card says so and Try again loads it', async ({
  page,
  request,
}) => {
  await signInAsAdmin(page, request);
  let failures = 1;
  await page.route('**/v1/admin/analytics/waiting', async (route) => {
    if (failures-- > 0) await route.fulfill({ status: 503, body: '' });
    else await route.continue();
  });

  await page.goto('/admin/analytics');

  const waiting = page.getByRole('region', { name: 'Reports waiting' });
  await expect(waiting).toContainText("Couldn't reach the server");
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await waiting.getByRole('button', { name: 'Try again' }).click();
  await expect(waiting.getByRole('link', { name: /^Game reports/ })).toBeVisible();
});

test('on a 320 px phone the range totals of a 1M-player site stay inside their tiles and the page does not scroll sideways', async ({
  page,
  request,
}) => {
  await signInAsAdmin(page, request);
  await page.route('**/v1/admin/analytics/daily?days=90', async (route) => {
    const response = await route.fetch();
    const body = (await response.json()) as { data: { days: Record<string, unknown>[] } };
    body.data.days = body.data.days.map(({ date }) => ({
      date,
      plays: 4_000_000,
      minutes: 30_000_000,
      swipePlays: 900_000,
      swipeMinutes: 5_000_000,
      newAccounts: 120_000,
      likes: 400_000,
      dislikes: 90_000,
      roomsCreated: 80_000,
      messagesSent: 9_000_000,
      voiceJoins: 70_000,
      voiceMinutes: 1_200_000,
    }));
    await route.fulfill({ response, json: body });
  });
  await page.setViewportSize({ width: 320, height: 800 });

  await page.goto('/admin/analytics?days=90');

  const totals = page.getByRole('region', { name: 'Totals for the range' });
  await expect(totals).toContainText('2,700,000,000');
  const sticksOut = await totals.locator('dl > div').evaluateAll((tiles) =>
    tiles.flatMap((tile) => {
      const edge = tile.getBoundingClientRect();
      return [...tile.children]
        .filter((part) => part.getBoundingClientRect().right > edge.right + 0.5)
        .map((part) => part.textContent);
    }),
  );
  expect(sticksOut).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});

test('the Analytics page colours each group of numbers and passes axe in light and dark', async ({
  page,
  request,
}) => {
  runSql(`
    INSERT INTO site_stats_daily (date, plays, minutes, new_accounts, rooms_created, swipe_plays, swipe_minutes)
    VALUES ((now() AT TIME ZONE 'UTC')::date - 1, 40, 80, 3, 2, 5, 9)
    ON CONFLICT (date) DO UPDATE SET plays = EXCLUDED.plays, minutes = EXCLUDED.minutes,
      new_accounts = EXCLUDED.new_accounts, rooms_created = EXCLUDED.rooms_created,
      swipe_plays = EXCLUDED.swipe_plays, swipe_minutes = EXCLUDED.swipe_minutes`);
  await signInAsAdmin(page, request);
  const groups = [
    ['Plays and minutes played', 'Plays', 'rgb(255, 194, 26)'],
    ['New Accounts and Ratings', 'New Accounts', 'rgb(43, 80, 232)'],
    ['Rooms, messages and Voice', 'Rooms created', 'rgb(18, 163, 122)'],
    ['Swipe feed', 'Swipe feed Plays', 'rgb(255, 79, 43)'],
    ['Reports waiting', null, 'rgb(255, 79, 43)'],
  ] as const;

  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme });
    await page.goto('/admin/analytics');
    const totals = page.getByRole('region', { name: 'Totals for the range' });
    for (const [region, total, colour] of groups) {
      const band = page.getByRole('region', { name: region }).getByRole('heading', { level: 2 });
      await expect(band.locator('..')).toHaveCSS('background-color', colour);
      if (total) {
        await expect(
          totals.locator('div', { has: page.getByRole('term').getByText(total, { exact: true }) }),
        ).toHaveCSS('border-left-color', colour);
      }
    }
    await expect(
      page
        .getByRole('region', { name: 'Top Games' })
        .getByRole('heading', { level: 2 })
        .locator('..'),
    ).toHaveCSS('background-color', 'rgb(255, 194, 26)');
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  }
});

test('a Player who opens /admin/analytics sees the not-found page', async ({ page, request }) => {
  await page.goto('/');
  await signInFromHeader(page, request, uniqueEmail('player'));
  await page.goto('/admin/analytics');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Wrong turn');
  await expect(page.getByRole('heading', { name: 'Analytics' })).toHaveCount(0);
});

test('the Analytics page shows the reports waiting with links to their queues, says GA4 is not set up and asks no Google host', async ({
  page,
  request,
}) => {
  await signInAsAdmin(page, request);
  runSql(`
    UPDATE reports SET status = 'resolved' WHERE status = 'open';
    UPDATE chat_reports SET status = 'dismissed' WHERE status = 'open';
    INSERT INTO reports (target_type, game_id, reason, created_at)
    SELECT 'game', id, reason::report_reason, now() - ago * interval '1 hour'
    FROM games, (VALUES ('stuck', 3), ('other', 1)) AS seeded (reason, ago)
    WHERE slug = '${hiddenSlug}';
    INSERT INTO chat_reports (reporter_user_id, reported_user_id, reason, created_at)
    SELECT (SELECT id FROM users ORDER BY id LIMIT 1), (SELECT id FROM users ORDER BY id DESC LIMIT 1),
      'spam', now() - interval '2 days'`);
  const traffic = await fakeGa4(page);

  await page.goto('/admin/analytics');

  const waiting = page.getByRole('region', { name: 'Reports waiting' });
  const gameReports = waiting.getByRole('link', { name: /^Game reports/ });
  const chatReports = waiting.getByRole('link', { name: /^Chat reports/ });
  await expect(gameReports).toHaveText(/Oldest came in 3 hours ago\s*2 waiting$/);
  await expect(chatReports).toHaveText(/Oldest came in 2 days ago\s*1 waiting$/);
  const visitors = page.getByRole('region', { name: 'Visitors' });
  await expect(visitors).toContainText(
    'Google Analytics is not set up yet; the owner adds the measurement ID.',
  );
  await expect(visitors.getByRole('link')).toHaveCount(0);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await settle(page);
  expect(traffic.googleRequests).toEqual([]);

  await gameReports.click();
  await expect(page).toHaveURL('/admin/reports');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Reports');
  await page.goBack();
  await chatReports.click();
  await expect(page).toHaveURL('/admin/chat-reports');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Chat reports');

  runSql(`
    UPDATE reports SET status = 'resolved' WHERE status = 'open';
    UPDATE chat_reports SET status = 'dismissed' WHERE status = 'open';`);
  await page.goto('/admin/analytics');
  await expect(waiting.getByRole('link', { name: /^Game reports/ })).toHaveText(
    /Nothing waiting\s*0 waiting$/,
  );
});

test('resolving a second Game while the first is still saving keeps the first out of the queue', async ({
  page,
  request,
}) => {
  await signInAsAdmin(page, request);
  runSql(`
    UPDATE reports SET status = 'resolved' WHERE status = 'open';
    INSERT INTO reports (target_type, game_id, reason)
    SELECT 'game', id, 'stuck' FROM games WHERE slug IN ('lantern-lagoon', 'hopping-hamster');`);
  await page.route('**/v1/admin/games/*/reports/resolve', async (route) => {
    const slow = route.request().url().includes('/hopping-hamster/');
    await new Promise((resolve) => setTimeout(resolve, slow ? 1500 : 500));
    await route.continue();
  });

  await page.goto('/admin/reports');
  await page.getByRole('button', { name: 'Mark resolved: Lantern Lagoon' }).click();
  await page.getByRole('button', { name: 'Mark resolved: Hopping Hamster' }).click();

  await expect(page.getByRole('status')).toHaveText(
    'Hopping Hamster resolved. A new report brings it back.',
  );
  await expect(page.getByRole('row').filter({ hasText: 'Lantern Lagoon' })).toHaveCount(0);
  await expect(page.getByRole('row').filter({ hasText: 'Hopping Hamster' })).toHaveCount(0);
  await expect(page.getByText('No open reports')).toBeVisible();
});

test('changing the search while Load more is on its way lists only the Games that match', async ({
  page,
  request,
}) => {
  await signInAsAdmin(page, request);
  let releaseMore = () => {};
  const moreHeld = new Promise<void>((resolve) => (releaseMore = resolve));
  await page.route(/\/v1\/admin\/games(\?|$)/, async (route) => {
    const url = new URL(route.request().url());
    if (url.searchParams.has('cursor')) await moreHeld;
    else if (!url.searchParams.has('q')) url.searchParams.set('limit', '5');
    await route.continue({ url: url.href });
  });
  await page.goto('/admin/games');
  const rows = page.getByRole('row').filter({ has: page.getByRole('link') });
  await expect(rows).toHaveCount(5);

  await page.getByRole('button', { name: 'Load more' }).click();
  await page.getByRole('searchbox', { name: 'Search by title or slug' }).fill('golf-orbit');
  await expect(rows).toHaveCount(1);
  const moreAnswered = page.waitForResponse((response) => response.url().includes('cursor='));
  releaseMore();
  await (await moreAnswered).finished();
  await page.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve, 200))),
  );

  await expect(rows).toHaveCount(1);
  await expect(rows.getByRole('link', { name: 'Golf Orbit' })).toBeVisible();
});

test('an admin whose two-factor ran out while deciding a chat report is asked for a code', async ({
  page,
  request,
}) => {
  await signInAsAdmin(page, request);
  runSql(`
    INSERT INTO users (id, adult_confirmed_at, updated_at, chat_name)
    VALUES ('00000000-0000-7000-8000-00000000c354', now(), now(), 'TwoFactorReported'),
      ('00000000-0000-7000-8000-00000000d354', now(), now(), 'TwoFactorReporter')
    ON CONFLICT (id) DO NOTHING;
    UPDATE chat_reports SET status = 'dismissed' WHERE status = 'open';
    INSERT INTO chat_reports (reporter_user_id, reported_user_id, reason)
    VALUES ('00000000-0000-7000-8000-00000000d354', '00000000-0000-7000-8000-00000000c354', 'spam');`);

  await page.goto('/admin/chat-reports/00000000-0000-7000-8000-00000000c354');
  await expect(page.getByRole('heading', { name: 'TwoFactorReported' })).toBeVisible();
  runSql(`
    UPDATE sessions SET second_factor_at = now() - interval '13 hours'
    WHERE second_factor_at = (SELECT max(second_factor_at) FROM sessions);`);
  await page.getByRole('button', { name: 'Dismiss reports' }).click();

  await expect(page.getByRole('heading', { name: 'Enter your code' })).toBeVisible();
  await expect(page.getByText('That didn’t go through. Try again.')).toHaveCount(0);
});

test('setting up two-factor in a second tab lets the first tab into the panel', async ({
  page,
  request,
  context,
}) => {
  const key = await openSetUp(page, request);
  const second = await context.newPage();
  await second.goto('/admin');
  const secondKey = (
    (await second.getByText(/^[A-Z2-7]{4}( [A-Z2-7]{4})+$/).textContent()) ?? ''
  ).replace(/ /g, '');
  await turnOnTwoFactor(second, secondKey);

  await page.getByLabel('Type the six-digit code the app shows').fill(codeFor(key));
  await page.getByRole('button', { name: 'Turn on two-factor' }).click();
  await expect(page).toHaveURL(/\/admin\/(games|reports)$/);
  await expect(page.getByRole('navigation', { name: 'Admin' })).toBeVisible();
});

test('an admin signed out while setting up two-factor sees the not-found page, not a network error', async ({
  page,
  request,
  context,
}) => {
  await openSetUp(page, request);
  await context.clearCookies();
  await page.getByLabel('Type the six-digit code the app shows').fill('123456');
  await page.getByRole('button', { name: 'Turn on two-factor' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Wrong turn');
});

test('hiding a reported message that chat retention already deleted says it is gone and keeps the admin on the page', async ({
  page,
  request,
}) => {
  await signInAsAdmin(page, request);
  const reported = '00000000-0000-7000-8000-00000000e354';
  const evidence = JSON.stringify([
    {
      messageId: '00000000-0000-7000-8000-00000000f354',
      memberId: reported,
      chatName: 'RetentionReported',
      body: 'A message chat retention deleted',
      sentAt: '2026-11-01T10:00:00.000Z',
      reported: true,
      hidden: false,
    },
  ]);
  runSql(`
    INSERT INTO users (id, adult_confirmed_at, updated_at, chat_name)
    VALUES ('${reported}', now(), now(), 'RetentionReported'),
      ('00000000-0000-7000-8000-00000000d354', now(), now(), 'TwoFactorReporter')
    ON CONFLICT (id) DO NOTHING;
    UPDATE chat_reports SET status = 'dismissed' WHERE status = 'open';
    INSERT INTO chat_reports (reporter_user_id, reported_user_id, reason, evidence)
    VALUES ('00000000-0000-7000-8000-00000000d354', '${reported}', 'spam', '${evidence}'::jsonb);`);

  await page.goto(`/admin/chat-reports/${reported}`);
  await page.getByRole('button', { name: 'Hide this message for everyone' }).click();

  await expect(
    page.getByText('That message is already gone from the room, so there’s nothing to hide.'),
  ).toBeVisible();
  await expect(page.getByRole('heading', { name: 'RetentionReported' })).toBeVisible();
});

test('a Game page in the admin fits a 320 and a 360 pixel wide phone without scrolling sideways', async ({
  page,
  request,
}) => {
  await signInAsAdmin(page, request);
  for (const width of [320, 360]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto(`/admin/games/${textSlug}`);
    await expect(page.getByRole('list', { name: 'Swipe feed checks' })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
  }
});

test('a strike on reports another admin already dismissed says no strike was given', async ({
  page,
  request,
  context,
}) => {
  await signInAsAdmin(page, request);
  const reported = '00000000-0000-7000-8000-00000002c395';
  runSql(`
    INSERT INTO users (id, adult_confirmed_at, updated_at, chat_name)
    VALUES ('${reported}', now(), now(), 'TwoAdmins'),
      ('00000000-0000-7000-8000-00000000d354', now(), now(), 'TwoFactorReporter')
    ON CONFLICT (id) DO NOTHING;
    UPDATE chat_reports SET status = 'dismissed' WHERE status = 'open';
    INSERT INTO chat_reports (reporter_user_id, reported_user_id, reason)
    VALUES ('00000000-0000-7000-8000-00000000d354', '${reported}', 'spam');`);
  await page.goto(`/admin/chat-reports/${reported}`);
  await expect(page.getByRole('heading', { name: 'TwoAdmins' })).toBeVisible();

  const other = await context.newPage();
  await other.goto(`/admin/chat-reports/${reported}`);
  await other.getByRole('button', { name: 'Dismiss reports' }).click();
  await expect(other.getByText('Reports dismissed.')).toBeVisible();

  await page.getByRole('button', { name: 'Give a strike' }).click();
  await page.getByRole('button', { name: 'Give the strike' }).click();

  await expect(page.getByRole('heading', { name: 'Decision' })).toBeFocused();
  await expect(
    page.getByText('No strike given: these reports were already decided.'),
  ).toBeVisible();
  await expect(page.getByText('Strike given.')).toHaveCount(0);
  await expect(page.getByText('0 strikes in 180 days')).toBeVisible();
});

test('a dismiss on reports another admin already struck says nothing was dismissed', async ({
  page,
  request,
  context,
}) => {
  await signInAsAdmin(page, request);
  const reported = '00000000-0000-7000-8000-00000003c395';
  runSql(`
    INSERT INTO users (id, adult_confirmed_at, updated_at, chat_name)
    VALUES ('${reported}', now(), now(), 'StruckFirst'),
      ('00000000-0000-7000-8000-00000000d354', now(), now(), 'TwoFactorReporter')
    ON CONFLICT (id) DO NOTHING;
    UPDATE chat_reports SET status = 'dismissed' WHERE status = 'open';
    INSERT INTO chat_reports (reporter_user_id, reported_user_id, reason)
    VALUES ('00000000-0000-7000-8000-00000000d354', '${reported}', 'spam');`);
  await page.goto(`/admin/chat-reports/${reported}`);
  await expect(page.getByRole('heading', { name: 'StruckFirst' })).toBeVisible();

  const other = await context.newPage();
  await other.goto(`/admin/chat-reports/${reported}`);
  await other.getByRole('button', { name: 'Give a strike' }).click();
  await other.getByRole('button', { name: 'Give the strike' }).click();
  await expect(other.getByText('Strike given.')).toBeVisible();

  await page.getByRole('button', { name: 'Dismiss reports' }).click();

  await expect(
    page.getByText('Nothing dismissed: another admin gave a strike first.'),
  ).toBeVisible();
  await expect(page.getByText('Reports dismissed.')).toHaveCount(0);
});

test('the two-factor screens sit in a main landmark and pass axe in light and dark', async ({
  page,
  request,
}) => {
  const key = await openSetUp(page, request);
  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme });
    await expect(page.getByRole('main')).toContainText('Set up two-factor sign-in');
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  }

  await turnOnTwoFactor(page, key);
  runSql(`
    UPDATE sessions SET second_factor_at = now() - interval '13 hours'
    WHERE second_factor_at = (SELECT max(second_factor_at) FROM sessions);`);
  await page.goto('/admin');
  await expect(page.getByRole('heading', { name: 'Enter your code' })).toBeVisible();
  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme });
    await expect(page.getByRole('main')).toContainText('Enter your code');
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  }
});

test('a chat report page with a 20-character chat name fits a 320 pixel wide phone', async ({
  page,
  request,
}) => {
  await signInAsAdmin(page, request);
  const reported = '00000000-0000-7000-8000-00000004c395';
  runSql(`
    INSERT INTO users (id, adult_confirmed_at, updated_at, chat_name)
    VALUES ('${reported}', now(), now(), 'Wwwwwwwwwwwwwwwwwwww'),
      ('00000000-0000-7000-8000-00000000d354', now(), now(), 'TwoFactorReporter')
    ON CONFLICT (id) DO NOTHING;
    INSERT INTO chat_reports (reporter_user_id, reported_user_id, reason)
    VALUES ('00000000-0000-7000-8000-00000000d354', '${reported}', 'spam');`);
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto(`/admin/chat-reports/${reported}`);
  await expect(page.getByRole('heading', { name: 'Wwwwwwwwwwwwwwwwwwww' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);

  await page.getByRole('button', { name: 'Give a strike' }).click();
  await expect(page.getByRole('group', { name: 'Confirm strike' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
});

test('a chat decision that went through says so even when the page cannot refresh afterwards', async ({
  page,
  request,
}) => {
  await signInAsAdmin(page, request);
  const reported = '00000000-0000-7000-8000-00000001c354';
  runSql(`
    INSERT INTO users (id, adult_confirmed_at, updated_at, chat_name)
    VALUES ('${reported}', now(), now(), 'DroppedReload'),
      ('00000000-0000-7000-8000-00000000d354', now(), now(), 'TwoFactorReporter')
    ON CONFLICT (id) DO NOTHING;
    UPDATE chat_reports SET status = 'dismissed' WHERE status = 'open';
    INSERT INTO chat_reports (reporter_user_id, reported_user_id, reason)
    VALUES ('00000000-0000-7000-8000-00000000d354', '${reported}', 'spam');`);

  await page.goto(`/admin/chat-reports/${reported}`);
  await expect(page.getByRole('heading', { name: 'DroppedReload' })).toBeVisible();
  await page.route(`**/v1/admin/chat-reports/${reported}`, (route) => route.abort());
  await page.getByRole('button', { name: 'Dismiss reports' }).click();

  await expect(page.getByText('Reports dismissed.')).toBeVisible();
  await expect(page.getByText('That didn’t go through. Try again.')).toHaveCount(0);
});
