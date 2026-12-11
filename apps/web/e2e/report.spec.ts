import { type APIRequestContext, expect, type Page, type Request, test } from '@playwright/test';
import { blockGameHosts } from './block-game-hosts';
import { comparable } from './comparable-html';
import { playOnThisDevice } from './sign-in-steps';

test.beforeEach(async ({ page }) => {
  await blockGameHosts({ page });
  const octet = () => Math.floor(Math.random() * 250) + 1;
  await page.setExtraHTTPHeaders({ 'x-forwarded-for': `10.${octet()}.${octet()}.${octet()}` });
});

function collectReports(page: Page): Request[] {
  const sent: Request[] = [];
  page.on('request', (request) => {
    if (request.method() === 'POST' && new URL(request.url()).pathname === '/v1/reports') {
      sent.push(request);
    }
  });
  return sent;
}

const storageOf = (page: Page) =>
  page.evaluate(() => ({
    cookie: document.cookie,
    local: JSON.stringify({ ...localStorage }),
    session: JSON.stringify({ ...sessionStorage }),
  }));

const openReport = (page: Page) =>
  page.getByRole('button', { name: 'Report a problem', exact: true }).click();

test('reporting sends one request with the picked reason and thanks the Player', async ({
  page,
}) => {
  const sent = collectReports(page);
  await page.goto('/game/golf-orbit');

  const control = page.getByRole('button', { name: 'Report a problem', exact: true });
  await expect(control).toHaveAttribute('aria-expanded', 'false');
  await openReport(page);
  await expect(control).toHaveAttribute('aria-expanded', 'true');
  const reasons = page.getByRole('group', { name: 'What’s wrong with this game?' });
  await expect(reasons.getByRole('button')).toHaveText([
    'The game doesn’t load',
    'It freezes or gets stuck',
    'It isn’t suitable for everyone',
    'Something else',
  ]);
  await reasons.getByRole('button', { name: 'It freezes or gets stuck' }).click();

  const thanks = page.getByRole('status').filter({ hasText: 'Thanks for telling us' });
  await expect(thanks).toBeVisible();
  await expect(thanks).toBeFocused();
  await expect(thanks).toContainText('We’ll take a look at this game.');
  await expect(page.getByText('Reported, thanks')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Report a problem' })).toHaveCount(0);
  expect(sent).toHaveLength(1);
  expect(sent[0]?.postDataJSON()).toEqual({ gameSlug: 'golf-orbit', reason: 'stuck' });
  expect((await sent[0]?.response())?.status()).toBe(202);
});

test('a not-loading report offers three other Games to play', async ({ page }) => {
  const sent = collectReports(page);
  await page.goto('/game/golf-orbit');

  await openReport(page);
  await page.getByRole('button', { name: 'The game doesn’t load' }).click();

  const thanks = page.getByRole('status').filter({ hasText: 'Thanks, we’ll check this game' });
  await expect(thanks).toBeVisible();
  await expect(thanks).toContainText('Play one of these meanwhile:');
  const picks = thanks.getByRole('link');
  await expect(picks).toHaveCount(3);
  expect(await picks.first().getAttribute('href')).toMatch(/^\/game\/(?!golf-orbit$)/);
  await expect(page.getByText('Reported, thanks')).toBeVisible();
  expect(sent.map((request) => request.postDataJSON())).toEqual([
    { gameSlug: 'golf-orbit', reason: 'not-loading' },
  ]);
});

test('the control is reachable and usable from the keyboard', async ({ page }) => {
  const sent = collectReports(page);
  await page.goto('/game/golf-orbit');

  const control = page.getByRole('button', { name: 'Report a problem', exact: true });
  await control.focus();
  await page.keyboard.press('Enter');
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'The game doesn’t load' })).toBeFocused();
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');

  await expect(page.getByRole('status').filter({ hasText: 'Thanks for telling us' })).toBeFocused();
  expect(sent.map((request) => request.postDataJSON())).toEqual([
    { gameSlug: 'golf-orbit', reason: 'stuck' },
  ]);
});

test('"Not loading? Tell us" in the loading moment sends not-loading in one tap', async ({
  page,
}) => {
  const sent = collectReports(page);
  await page.clock.install();
  await page.route(/^https:\/\/([a-z0-9-]+\.)?playgama\.com\//, () => undefined);
  await page.goto('/game/master-chess');
  await expect(page.getByText('Loading Master Chess')).toBeVisible();
  await page.clock.fastForward(10_000);

  await page.getByRole('button', { name: 'Not loading? Tell us' }).click();

  await expect(
    page.getByRole('status').filter({ hasText: 'Thanks, we’ll check this game.' }),
  ).toBeVisible();
  await expect(page.getByText('Reported, thanks')).toBeVisible();
  expect(sent.map((request) => request.postDataJSON())).toEqual([
    { gameSlug: 'master-chess', reason: 'not-loading' },
  ]);
});

test('with reports failing, the short error shows, the Game still plays and a retry works', async ({
  page,
}) => {
  let failing = true;
  await page.route('**/v1/reports', (route) =>
    failing ? route.fulfill({ status: 503, body: '' }) : route.fallback(),
  );
  await page.goto('/game/golf-orbit');
  const frame = page.locator('iframe[title="Play Golf Orbit"]');
  await expect(frame).toHaveAttribute('src', /golf-orbit/);

  await openReport(page);
  await page.getByRole('button', { name: 'Something else' }).click();

  await expect(
    page.getByRole('status').filter({ hasText: 'Couldn’t send, try again' }),
  ).toBeVisible();
  await expect(frame).toBeVisible();
  await expect(frame).toHaveAttribute('src', /golf-orbit/);
  failing = false;
  await page.getByRole('button', { name: 'Something else' }).click();
  await expect(page.getByText('Reported, thanks')).toBeVisible();
});

test('the report island writes no cookie or storage entry', async ({ page }) => {
  await playOnThisDevice(page, 'golf-orbit');
  await expect(page.getByRole('button', { name: 'Report a problem' })).toBeVisible();
  const before = await storageOf(page);

  await openReport(page);
  await page.getByRole('button', { name: 'Something else' }).click();
  await expect(page.getByText('Reported, thanks')).toBeVisible();

  expect(await storageOf(page)).toEqual(before);
  expect(await page.context().cookies()).toEqual([]);
});

const gamePage = async (request: APIRequestContext) =>
  (await request.get('/game/golf-orbit')).text();

test('the Game page HTML is the same on two visits', async ({ request }) => {
  const first = await gamePage(request);
  const second = await gamePage(request);

  expect(first).toContain('Report a problem');
  expect(comparable(second)).toEqual(comparable(first));
});
