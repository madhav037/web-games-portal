import { type APIRequestContext, expect, type Page, type TestInfo } from '@playwright/test';
import { fakeResendUrl } from './site';

let nextIp = Math.floor(Math.random() * 250);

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
  landing: string | RegExp = '/',
) {
  const mailsBefore = (await mailsTo(request, email)).length;
  await sheet.getByLabel('Email').fill(email);
  await sheet.getByRole('button', { name: 'Email me a sign-in link' }).click();
  const link = new URL(await linkMailedTo(request, email, mailsBefore));
  await page.goto(link.pathname + link.search);
  await page.getByRole('main').getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(landing);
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
