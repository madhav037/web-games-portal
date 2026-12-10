import { type APIRequestContext, expect, type Page, test } from '@playwright/test';
import { blockGameHosts } from './block-game-hosts';
import { fakeResendUrl } from './site';

let nextIp = 1;

test.beforeEach(async ({ page }, testInfo) => {
  await blockGameHosts({ page });
  await page.setExtraHTTPHeaders({
    'x-forwarded-for': `192.0.2.${(testInfo.workerIndex * 40 + nextIp++) % 250}`,
  });
});

const uniqueEmail = (label: string) =>
  `${label}-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.com`;

async function linkMailedTo(request: APIRequestContext, email: string): Promise<string> {
  let link: string | undefined;
  await expect
    .poll(async () => {
      const response = await request.get(`${fakeResendUrl}/emails?to=${encodeURIComponent(email)}`);
      const { data } = (await response.json()) as { data: { text: string }[] };
      link = data.at(-1)?.text.match(/https?:\S+/)?.[0];
      return link;
    })
    .toBeTruthy();
  return link ?? '';
}

async function openSignIn(page: Page) {
  await page.getByRole('banner').getByRole('button', { name: 'Sign in' }).click();
  return page.getByRole('dialog');
}

test('under 13 gets a kind answer, can keep playing and is not asked again', async ({ page }) => {
  await page.goto('/');
  const sheet = await openSignIn(page);
  await expect(sheet.getByRole('heading', { name: 'What year were you born?' })).toBeVisible();

  await sheet
    .getByLabel('Year', { exact: true })
    .selectOption(String(new Date().getFullYear() - 8));
  await sheet.getByRole('button', { name: 'Next' }).click();

  await expect(sheet.getByRole('heading', { name: 'Thanks for telling us' })).toBeVisible();
  await expect(sheet.getByRole('textbox')).toHaveCount(0);
  await sheet.getByRole('button', { name: 'Keep playing' }).click();
  await expect(sheet).toBeHidden();

  await page.reload();
  const again = await openSignIn(page);
  await expect(again.getByRole('heading', { name: 'Thanks for telling us' })).toBeVisible();
});

test('signs in through the emailed link, shows the avatar and signs out', async ({
  page,
  request,
}) => {
  const email = uniqueEmail('sam');
  await page.goto('/');
  const sheet = await openSignIn(page);
  await sheet.getByLabel('Year', { exact: true }).selectOption('1990');
  await sheet.getByRole('button', { name: 'Next' }).click();
  await sheet.getByLabel('Email').fill(email);
  await sheet.getByRole('button', { name: 'Email me a sign-in link' }).click();
  await expect(sheet.getByRole('heading', { name: 'Check your email' })).toBeVisible();
  await expect(sheet).toContainText(email);

  const link = await linkMailedTo(request, email);
  expect(new URL(link).pathname).toBe('/sign-in/confirm');
  await page.goto(new URL(link).pathname + new URL(link).search);
  await expect(page.getByRole('heading', { name: 'Sign in to Playnest' })).toBeVisible();
  await page.getByRole('main').getByRole('button', { name: 'Sign in' }).click();

  await expect(page).toHaveURL('/');
  const avatar = page.getByRole('banner').getByRole('link', { name: 'Your account' });
  await expect(avatar).toHaveText('S');
  await page.reload();
  await expect(avatar).toHaveText('S');
  await expect(page.getByRole('banner').getByRole('button', { name: 'Sign in' })).toBeHidden();

  await avatar.click();
  await expect(page).toHaveURL('/account');
  await expect(page.getByRole('main')).toContainText(email);
  await page.getByRole('button', { name: 'Sign out' }).click();

  await expect(page).toHaveURL('/');
  await expect(page.getByRole('banner').getByRole('button', { name: 'Sign in' })).toBeVisible();
  await expect(avatar).toBeHidden();
  const me = await page.evaluate(() => fetch('/v1/me').then((response) => response.status));
  expect(me).toBe(401);
});

test('a used link says it has run out and offers a new one', async ({ page, request }) => {
  const email = uniqueEmail('used');
  await page.goto('/');
  await page.evaluate(() => localStorage.setItem('age-answer', 'adult'));
  const sheet = await openSignIn(page);
  await sheet.getByLabel('Email').fill(email);
  await sheet.getByRole('button', { name: 'Email me a sign-in link' }).click();
  const link = new URL(await linkMailedTo(request, email));

  await page.goto(link.pathname + link.search);
  await page.getByRole('main').getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL('/');

  await page.goto(link.pathname + link.search);
  await page.getByRole('main').getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('heading', { name: 'This link has run out' })).toBeVisible();
  await page.getByRole('main').getByLabel('Email').fill(email);
  await page.getByRole('button', { name: 'Send a new link' }).click();
  await expect(page.getByRole('status')).toContainText('A new link is on its way');
});

test('a new Account from a device with no age answer asks the year on the confirm page', async ({
  browser,
  page,
  request,
}) => {
  const email = uniqueEmail('new');
  await page.goto('/');
  const sheet = await openSignIn(page);
  await sheet.getByLabel('Year', { exact: true }).selectOption('1990');
  await sheet.getByRole('button', { name: 'Next' }).click();
  await sheet.getByLabel('Email').fill(email);
  await page.evaluate(() => localStorage.removeItem('age-answer'));
  await page.route('**/v1/auth/email-link', (route) =>
    route.continue({ postData: JSON.stringify({ email }) }),
  );
  await sheet.getByRole('button', { name: 'Email me a sign-in link' }).click();
  const link = new URL(await linkMailedTo(request, email));

  const otherDevice = await browser.newPage();
  await otherDevice.goto(link.pathname + link.search);
  await otherDevice.getByRole('main').getByRole('button', { name: 'Sign in' }).click();
  await expect(
    otherDevice.getByRole('heading', { name: 'What year were you born?' }),
  ).toBeVisible();
  await otherDevice.getByLabel('Year', { exact: true }).selectOption('1985');
  await otherDevice.getByRole('button', { name: 'Next' }).click();

  await expect(otherDevice).toHaveURL('/');
  await expect(
    otherDevice.getByRole('banner').getByRole('link', { name: 'Your account' }),
  ).toHaveText('N');
  await otherDevice.close();
});

async function signedInCookie(request: APIRequestContext, baseURL: string): Promise<string> {
  const email = uniqueEmail('html');
  const headers = { origin: baseURL, 'x-forwarded-for': '192.0.2.251' };
  const asked = await request.post('/v1/auth/email-link', {
    headers,
    data: { email, ageConfirmed: true },
  });
  expect(asked.status()).toBe(202);
  const token = new URL(await linkMailedTo(request, email)).searchParams.get('token');
  const confirmed = await request.post('/v1/auth/email-link/confirm', {
    headers,
    data: { token },
  });
  expect(confirmed.status()).toBe(204);
  const cookie = confirmed
    .headersArray()
    .find(
      ({ name, value }) =>
        name.toLowerCase() === 'set-cookie' && value.startsWith('__Host-session='),
    );
  return cookie?.value.split(';')[0] ?? '';
}

test('public pages are the same HTML signed in and signed out', async ({ playwright, baseURL }) => {
  const site = baseURL ?? 'http://localhost:3000';
  const signedIn = await playwright.request.newContext({ baseURL: site });
  const signedOut = await playwright.request.newContext({ baseURL: site });
  const cookie = await signedInCookie(signedIn, site);
  expect((await signedIn.get('/v1/me', { headers: { cookie } })).status()).toBe(200);

  for (const path of ['/', '/game/golf-orbit', '/browse']) {
    await signedOut.get(path);
    const without = await (await signedOut.get(path)).text();
    const withCookie = await (await signedIn.get(path, { headers: { cookie } })).text();
    expect(withCookie).toBe(without);
  }
  await signedIn.dispose();
  await signedOut.dispose();
});
