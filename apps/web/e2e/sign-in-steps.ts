import { type APIRequestContext, expect, type Page, type TestInfo } from '@playwright/test';
import { fakeResendUrl } from './site';

let nextIp = 1;

export async function useFreshClientIp(page: Page, testInfo: TestInfo, subnet: string) {
  await page.setExtraHTTPHeaders({
    'x-forwarded-for': `${subnet}.${(testInfo.workerIndex * 40 + nextIp++) % 250}`,
  });
}

export const uniqueEmail = (label: string) =>
  `${label}-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.com`;

async function mailsTo(request: APIRequestContext, email: string): Promise<{ text: string }[]> {
  const response = await request.get(`${fakeResendUrl}/emails?to=${encodeURIComponent(email)}`);
  return ((await response.json()) as { data: { text: string }[] }).data;
}

export async function linkMailedTo(
  request: APIRequestContext,
  email: string,
  mailsBefore = 0,
): Promise<string> {
  let link: string | undefined;
  await expect
    .poll(async () => {
      const mails = await mailsTo(request, email);
      link = mails.length > mailsBefore ? mails.at(-1)?.text.match(/https?:\S+/)?.[0] : undefined;
      return link;
    })
    .toBeTruthy();
  return link ?? '';
}

export async function openSignIn(page: Page) {
  await page.getByRole('banner').getByRole('button', { name: 'Sign in' }).click();
  return page.getByRole('dialog');
}

export async function signInByEmailLink(
  page: Page,
  request: APIRequestContext,
  sheet: ReturnType<Page['getByRole']>,
  email: string,
) {
  const mailsBefore = (await mailsTo(request, email)).length;
  await sheet.getByLabel('Email').fill(email);
  await sheet.getByRole('button', { name: 'Email me a sign-in link' }).click();
  const link = new URL(await linkMailedTo(request, email, mailsBefore));
  await page.goto(link.pathname + link.search);
  await page.getByRole('main').getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL('/');
}

export async function signInFromHeader(page: Page, request: APIRequestContext, email: string) {
  await signInWithSheet(page, request, await openSignIn(page), email);
}

export async function signInWithSheet(
  page: Page,
  request: APIRequestContext,
  sheet: ReturnType<Page['getByRole']>,
  email: string,
) {
  await sheet.getByLabel('Year', { exact: true }).selectOption('1990');
  await sheet.getByRole('button', { name: 'Next' }).click();
  await signInByEmailLink(page, request, sheet, email);
}

export async function playOnThisDevice(page: Page, slug: string) {
  await page.goto(`/game/${slug}`);
  await expect
    .poll(() => page.evaluate(() => localStorage.getItem('recent-games')))
    .toContain(`"slug":"${slug}"`);
}

export async function signedInCookie(
  request: APIRequestContext,
  baseURL: string,
  clientIp: string,
): Promise<string> {
  const email = uniqueEmail('html');
  const headers = { origin: baseURL, 'x-forwarded-for': clientIp };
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

const flightChunk = /<script>self\.__next_f\.push\(\[1,"([^]*?)"\]\)<\/script>/g;
const surprisePick = /\/game\/[a-z0-9-]+(?=(?:(?!\/game\/)[^]){0,160}?icon)/g;

export const comparableHtml = (html: string) => {
  const flight = [...html.matchAll(flightChunk)].map(([, chunk]) => chunk).join('');
  return [
    ...html.replace(flightChunk, '').split('<'),
    ...flight
      .replace(surprisePick, '/game/surprise')
      .replace(/\$L?[0-9a-f]+(?::\w+)*/g, '$')
      .split(/\\n|[0-9a-f]{1,3}:(?:T[0-9a-f]+,)?/),
  ]
    .map((part) => part.replace(/\$L?[0-9a-f]+\b/g, '$').replace(/\b([SBP]):\d+\b/g, '$1:'))
    .sort();
};
