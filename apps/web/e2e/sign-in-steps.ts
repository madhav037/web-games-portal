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

export async function linkMailedTo(request: APIRequestContext, email: string): Promise<string> {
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
  await sheet.getByLabel('Email').fill(email);
  await sheet.getByRole('button', { name: 'Email me a sign-in link' }).click();
  const link = new URL(await linkMailedTo(request, email));
  await page.goto(link.pathname + link.search);
  await page.getByRole('main').getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL('/');
}
