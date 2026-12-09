import { expect, test } from '@playwright/test';
import { blockGameHosts } from './block-game-hosts';

test.beforeEach(blockGameHosts);

test('robots.txt lets every crawler in and names the AI search crawlers', async ({ request }) => {
  const robots = await (await request.get('/robots.txt')).text();

  expect(robots).toMatch(/User-Agent: \*\s+Allow: \//);
  expect(robots).not.toContain('Disallow');
  for (const crawler of [
    'OAI-SearchBot',
    'ChatGPT-User',
    'PerplexityBot',
    'ClaudeBot',
    'Applebot',
  ]) {
    expect(robots).toContain(`User-Agent: ${crawler}`);
  }
});

for (const path of ['/', '/game/master-chess', '/category/puzzle', '/tag/casual', '/browse']) {
  test(`${path} may be indexed`, async ({ page }) => {
    await page.goto(path);

    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'index, follow');
  });
}

for (const path of ['/search', '/search?q=chess', '/recent', '/tag/relaxing']) {
  test(`${path} stays out of the index but its links are followed`, async ({ page }) => {
    await page.goto(path);

    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex, follow');
  });
}
