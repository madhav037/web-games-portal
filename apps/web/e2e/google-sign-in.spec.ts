import { expect, type Page, test } from '@playwright/test';
import { blockGameHosts } from './block-game-hosts';

let nextIp = 1;

test.beforeEach(async ({ page }, testInfo) => {
  await blockGameHosts({ page });
  await page.setExtraHTTPHeaders({
    'x-forwarded-for': `198.18.0.${(testInfo.workerIndex * 40 + nextIp++) % 250}`,
  });
});

const uniqueEmail = (label: string) =>
  `${label}-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.com`;

async function continueWithGoogle(page: Page) {
  await page.goto('/');
  const sheet = page.getByRole('dialog');
  await page.getByRole('banner').getByRole('button', { name: 'Log in' }).click();
  await sheet.getByLabel('Year', { exact: true }).selectOption('1990');
  await sheet.getByRole('button', { name: 'Next' }).click();
  await sheet.getByRole('link', { name: 'Continue with Google' }).click();
  await expect(page.getByRole('heading', { name: 'Fake Google sign-in' })).toBeVisible();
}

test('signs in with Google and shows the avatar', async ({ page }) => {
  const email = uniqueEmail('gina');
  await continueWithGoogle(page);

  await page.getByLabel('Email', { exact: true }).fill(email);
  await page.getByRole('button', { name: 'Continue' }).click();

  await expect(page).toHaveURL('/');
  const avatar = page.getByRole('banner').getByRole('link', { name: 'Your account' });
  await expect(avatar).toHaveText('G');
  await avatar.click();
  await expect(page.getByRole('main')).toContainText(email);
});

test('a new Google account that skipped the year question is sent back to answer it', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('banner').getByRole('button', { name: 'Log in' }).click();
  const sheet = page.getByRole('dialog');
  await sheet.getByRole('button', { name: 'I already have an account' }).click();
  await sheet.getByRole('link', { name: 'Continue with Google' }).click();
  await page.getByLabel('Email', { exact: true }).fill(uniqueEmail('newgina'));
  await page.getByRole('button', { name: 'Continue' }).click();

  await expect(page).toHaveURL('/sign-in/google?error=age-required');
  await expect(page.getByRole('main').getByRole('alert')).toContainText('new here');
});

test('cancelling at Google says sign-in did not finish', async ({ page }) => {
  await continueWithGoogle(page);

  await page.getByRole('button', { name: 'Cancel' }).click();

  await expect(page).toHaveURL('/sign-in/google?error=refused');
  await expect(page.getByRole('main').getByRole('alert')).toContainText(
    "Google login didn't finish",
  );
  await page.getByRole('link', { name: 'Back to playing' }).click();
  await expect(page.getByRole('banner').getByRole('button', { name: 'Log in' })).toBeVisible();
});
