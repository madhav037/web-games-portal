import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';
import { blockGameHosts } from '../block-game-hosts';
import { expectEachGameOnce, rankingRows } from '../home-page';
import { apiBaseUrl } from '../site';

test.beforeEach(blockGameHosts);

const region = (page: Page, name: string) => page.getByRole('region', { name, exact: true });

async function boxOf(page: Page, name: string) {
  const box = await region(page, name).boundingBox();
  if (!box) throw new Error(`${name} is not on the page`);
  return { top: box.y, bottom: box.y + box.height, left: box.x, right: box.x + box.width };
}

test('with play stats both rows show their Games with one real total of their plays and no count on the tiles', async ({
  page,
  request,
}) => {
  await page.goto('/');

  for (const row of rankingRows) {
    const ranked = (
      (await (await request.get(`${apiBaseUrl}/v1/${row.path}?limit=24`)).json()) as {
        data: { slug: string; plays: number }[];
      }
    ).data;
    const plays = new Map(ranked.map(({ slug, plays }) => [`/game/${slug}`, plays]));
    const tiles = await region(page, row.name).getByRole('link').all();
    expect(tiles.length).toBeGreaterThanOrEqual(4);
    let total = 0;
    for (const tile of tiles) {
      const count = plays.get((await tile.getAttribute('href')) ?? '');
      expect(count).toBeDefined();
      total += count ?? 0;
      await expect(tile).not.toHaveAccessibleName(/plays?$/);
      await expect(tile.locator('img')).toHaveAttribute('loading', 'lazy');
    }
    await expect(
      region(page, row.name).getByText(
        `These games: ${total.toLocaleString('en-US')} plays in the last ${row.days} days`,
        { exact: true },
      ),
    ).toBeVisible();
  }
});

test('the rows sit right after New this week and before the two-player panel, side by side on desktop', async ({
  page,
}, testInfo) => {
  await page.goto('/');

  const newThisWeek = await boxOf(page, 'New this week');
  const trending = await boxOf(page, 'Trending');
  const popular = await boxOf(page, 'Popular this week');
  const duo = await boxOf(page, 'Two players, one screen');
  expect(trending.top).toBeGreaterThan(newThisWeek.bottom);
  expect(duo.top).toBeGreaterThan(Math.max(trending.bottom, popular.bottom));
  if (testInfo.project.name === 'seeded-desktop') {
    expect(popular.top).toBe(trending.top);
    expect(popular.left).toBeGreaterThan(trending.right);
  } else {
    expect(popular.top).toBeGreaterThan(trending.bottom);
  }
});

test('no Game in the rows repeats one shown higher on the page', async ({ page }) => {
  await page.goto('/');

  await expect(region(page, 'Trending')).toBeVisible();
  await expectEachGameOnce(page);
});

test('a keyboard reaches a ranked Game and opens it', async ({ page }) => {
  await page.route('**/v1/events', (route) => route.fulfill({ status: 202 }));
  await page.goto('/');

  const tile = region(page, 'Trending').getByRole('link').first();
  const href = (await tile.getAttribute('href')) ?? '';
  await tile.focus();
  await expect(tile).toBeFocused();
  await page.keyboard.press('Enter');

  await expect(page).toHaveURL(href);
});

test('the rows are the same public HTML on every visit', async ({ request }) => {
  const rowsOf = (html: string) =>
    html.slice(
      html.indexOf('aria-labelledby="trending"'),
      html.indexOf('aria-labelledby="more-categories"'),
    );
  const first = await (await request.get('/')).text();
  const second = await (await request.get('/', { headers: { cookie: 'returning=1' } })).text();

  expect(rowsOf(first)).toContain('id="popular"');
  expect(rowsOf(second)).toBe(rowsOf(first));
});

for (const colorScheme of ['light', 'dark'] as const) {
  test(`axe finds no violations in the rows in ${colorScheme} mode`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    await page.goto('/');

    await expect(region(page, 'Trending')).toBeVisible();
    const { violations } = await new AxeBuilder({ page })
      .include('section[aria-labelledby="trending"]')
      .include('section[aria-labelledby="popular"]')
      .analyze();
    expect(violations.map(({ id }) => id)).toEqual([]);
  });
}
