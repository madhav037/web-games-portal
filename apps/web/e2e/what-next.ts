import { expect, type Page } from '@playwright/test';

export async function playThenLeaveFullscreen(page: Page) {
  await page
    .getByRole('button', { name: /^(Play fullscreen|Fullscreen)$/ })
    .first()
    .click();
  await page.getByRole('button', { name: 'Exit fullscreen' }).click();
  await expect(page.getByRole('button', { name: 'Exit fullscreen' })).toBeHidden();
}

export async function playAMinuteThenLeaveFullscreen(page: Page) {
  await expect(page.getByText(/^Loading /)).toBeHidden();
  await page.clock.fastForward(61_000);
  await playThenLeaveFullscreen(page);
}

export const whatNextSheet = (page: Page) =>
  page.getByRole('dialog', { name: 'Nice one! Up next' });
