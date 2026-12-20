import { expect, test } from '@playwright/test';
import { blockGameHosts } from './block-game-hosts';

test.beforeEach(blockGameHosts);

const lanternLagoonMd5 = 'a1'.repeat(16);

test('a GameDistribution sample Game shows on the home page', async ({ page }) => {
  await page.goto('/');

  await expect(page.getByRole('main').getByText('Lantern Lagoon').first()).toBeVisible();
});

test('a GameDistribution Game page frames the embed URL with gd_sdk_referrer_url set to that page', async ({
  page,
}) => {
  await page.goto('/game/lantern-lagoon');

  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Lantern Lagoon');
  const frame = page.getByTitle('Play Lantern Lagoon');
  await expect(frame).toHaveAttribute(
    'src',
    `https://html5.gamedistribution.com/${lanternLagoonMd5}/?gd_sdk_referrer_url=${encodeURIComponent(page.url())}`,
  );
  const src = new URL((await frame.getAttribute('src')) ?? '');
  expect(src.searchParams.get('gd_sdk_referrer_url')).toBe(page.url());
});

test('the GameDistribution copy of a Game already on another Feed is not found', async ({
  page,
}) => {
  const response = await page.goto('/game/rocket-rally-2');

  expect(response?.status()).toBe(404);
  await expect(page.getByRole('heading', { level: 1 })).toContainText('has left the arcade');
});
