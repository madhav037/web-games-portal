import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { type APIRequestContext, expect, type Page } from '@playwright/test';
import { base32Decode, totpCode, totpStep } from '../../api/src/modules/admin/totp';
import { signInFromHeader, uniqueEmail } from './sign-in-steps';

const apiRoot = fileURLToPath(new URL('../../api', import.meta.url));

export function grantAdmin(email: string) {
  execFileSync('node', ['dist/admin-cli.js', 'grant', email], {
    cwd: apiRoot,
    env: { ...process.env, PORT: '3001', WEB_ORIGIN: 'http://localhost:3000' },
    stdio: 'ignore',
  });
}

export const codeFor = (key: string) => totpCode(base32Decode(key), totpStep(new Date()));

export async function signInAsAdmin(page: Page, request: APIRequestContext) {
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
  await expect(page).toHaveURL(/\/admin\/(games|reports)$/);
}
