import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { type APIRequestContext, expect, type Page, test } from '@playwright/test';
import { base32Decode, totpCode, totpStep } from '../../api/src/modules/admin/totp';
import { blockGameHosts } from './block-game-hosts';
import { comparable, signedInCookie } from './same-html';
import { signInFromHeader, uniqueEmail, useFreshClientIp } from './sign-in-steps';

const repoRoot = fileURLToPath(new URL('../../..', import.meta.url));
const hiddenSlug = 'word-finder';
const textSlug = 'nuts-puzzle-sort-by-color';
const ownDescription = 'Sort the nuts onto matching bolts, one colour per bolt.';

function grantAdmin(email: string) {
  execFileSync('pnpm', ['--silent', 'admin:grant', email], {
    cwd: repoRoot,
    env: { ...process.env, PORT: '3001', WEB_ORIGIN: 'http://localhost:3000' },
    stdio: 'ignore',
  });
}

const codeFor = (key: string) => totpCode(base32Decode(key), totpStep(new Date()));

async function signInAsAdmin(page: Page, request: APIRequestContext) {
  const email = uniqueEmail('admin');
  await page.goto('/');
  await signInFromHeader(page, request, email);
  grantAdmin(email);
  await page.goto('/admin');
  const key = (await page.getByText(/^[A-Z2-7]{4}( [A-Z2-7]{4})+$/).textContent()) ?? '';
  await page
    .getByLabel('Type the six-digit code the app shows')
    .fill(codeFor(key.replace(/ /g, '')));
  await page.getByRole('button', { name: 'Turn on two-factor' }).click();
  await expect(page.getByRole('heading', { name: 'Games' })).toBeVisible();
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

  await page.goto('/');
  await signInFromHeader(page, request, uniqueEmail('player'));
  await page.goto('/admin/games');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Wrong turn');
  await expect(page.getByRole('heading', { name: 'Games' })).toHaveCount(0);
});

test('admin pages tell search engines to stay out', async ({ page }) => {
  for (const path of ['/admin/games', '/admin/games/golf-orbit', '/admin/second-factor']) {
    await page.goto(path);
    await expect(page.locator('meta[name="robots"][content="noindex, nofollow"]')).toHaveCount(1);
  }
});

test('an admin sets up two-factor, hides a Game and shows it again', async ({ page, request }) => {
  const email = uniqueEmail('admin');
  await page.goto('/');
  await signInFromHeader(page, request, email);
  grantAdmin(email);

  await page.goto('/admin');
  await expect(page.getByRole('heading', { name: 'Set up two-factor sign-in' })).toBeVisible();
  const key = (await page.getByText(/^[A-Z2-7]{4}( [A-Z2-7]{4})+$/).textContent()) ?? '';
  await expect(page.getByRole('link', { name: 'On this phone: open the app' })).toHaveAttribute(
    'href',
    /^otpauth:\/\/totp\/[^:]+:admin\?secret=/,
  );
  await page.getByLabel('Type the six-digit code the app shows').fill('000000');
  await page.getByRole('button', { name: 'Turn on two-factor' }).click();
  await expect(page.getByText("That code didn't work")).toBeVisible();
  await page
    .getByLabel('Type the six-digit code the app shows')
    .fill(codeFor(key.replace(/ /g, '')));
  await page.getByRole('button', { name: 'Turn on two-factor' }).click();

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

test("an admin writes our own description, and clearing it brings the Feed's back", async ({
  page,
  request,
}) => {
  const [feedMeta] = await gamePageText(page, textSlug);
  await signInAsAdmin(page, request);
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
    const without = await (await signedOut.get(path)).text();
    const withCookie = await (await signedIn.get(path, { headers: { cookie } })).text();
    expect(comparable(withCookie)).toEqual(comparable(without));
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
