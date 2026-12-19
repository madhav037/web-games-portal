import { expect, type Page } from '@playwright/test';

export async function expectEachGameOnce(page: Page) {
  const pickHref = await page
    .getByRole('region', { name: 'Today’s pick' })
    .getByRole('link', { name: /^Play / })
    .first()
    .getAttribute('href');
  const hrefs = await page
    .locator('main section:not([aria-label="Today’s pick"]) a[href^="/game/"]')
    .evaluateAll((links) => links.map((link) => link.getAttribute('href')));
  expect(hrefs.length).toBeGreaterThan(0);
  expect(new Set([pickHref, ...hrefs]).size).toBe(hrefs.length + 1);
}

export const rankingRows = [
  { name: 'Trending', path: 'trending-games', days: 2 },
  { name: 'Popular this week', path: 'popular-games', days: 7 },
];
