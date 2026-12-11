import { expect, test } from '@playwright/test';
import { blockGameHosts } from '../block-game-hosts';
import { apiBaseUrl } from '../site';

test.beforeEach(blockGameHosts);

for (const [slug, title, atLeast, atMost] of [
  ['tile-valley', 'Tile Valley', 8, 24],
  ['golf-orbit', 'Golf Orbit', 1, 7],
] as const) {
  test(`the seeded Catalog gives ${title} between ${atLeast} and ${atMost} close matches on its page`, async ({
    page,
    request,
  }) => {
    const { data } = (await (
      await request.get(`${apiBaseUrl}/v1/games/${slug}/games-like`)
    ).json()) as { data: { matchCount: number; games: unknown[] } };
    expect(data.matchCount).toBeGreaterThanOrEqual(atLeast);
    expect(data.games.length).toBeLessThanOrEqual(atMost);
    if (atMost < 24) expect(data.matchCount).toBeLessThanOrEqual(atMost);

    await page.goto(`/games-like/${slug}`);

    await expect(page.getByRole('heading', { level: 1 })).toHaveText(`Games like ${title}`);
    await expect(page.getByRole('list', { name: 'Close matches' }).getByRole('link')).toHaveCount(
      data.games.length,
    );
  });
}
