import { expect, test } from '@playwright/test';
import { blockGameHosts } from './block-game-hosts';
import { apiBaseUrl } from './site';

test.beforeEach(blockGameHosts);

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  test('a Games like page shows its heading, a way back to the Game and its close matches in the first HTML', async ({
    page,
    request,
  }) => {
    const answer = (await (
      await request.get(`${apiBaseUrl}/v1/games/tile-valley/games-like`)
    ).json()) as { data: { games: { slug: string; title: string }[] } };
    const matches = answer.data.games;
    expect(matches.length).toBeGreaterThan(0);

    const response = await page.goto('/games-like/tile-valley');

    expect(response?.status()).toBe(200);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Games like Tile Valley');
    await expect(page.getByRole('link', { name: 'Back to Tile Valley' })).toHaveAttribute(
      'href',
      '/game/tile-valley',
    );
    const tiles = page.getByRole('main').getByRole('list').getByRole('link');
    await expect(tiles).toHaveCount(matches.length);
    for (const [index, { slug, title }] of matches.entries()) {
      await expect(tiles.nth(index)).toHaveAttribute('href', `/game/${slug}`);
      await expect(tiles.nth(index)).toContainText(title);
    }
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
  });
});

for (const [slug, title] of [
  ['box-stacker', 'Box Stacker'],
  ['no-such-game', 'No Such Game'],
]) {
  test(`a Games like page for ${slug} shows the Game not-found page`, async ({ page }) => {
    const response = await page.goto(`/games-like/${slug}`);

    expect(response?.status()).toBe(404);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(
      `${title} has left the arcade`,
    );
  });
}
