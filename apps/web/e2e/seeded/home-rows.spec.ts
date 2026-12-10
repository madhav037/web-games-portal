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

test('with play stats both rows show each Game with its real play count', async ({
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
    await expect(region(page, row.name).getByText(row.subline)).toBeVisible();
    const tiles = await region(page, row.name).getByRole('link').all();
    expect(tiles.length).toBeGreaterThanOrEqual(4);
    for (const tile of tiles) {
      const count = plays.get((await tile.getAttribute('href')) ?? '');
      expect(count).toBeDefined();
      await expect(tile).toHaveAccessibleName(
        new RegExp(` ${(count ?? 0).toLocaleString('en-US')} plays$`),
      );
      await expect(tile.locator('img')).toHaveAttribute('loading', 'lazy');
    }
  }
});

test('the rows sit after the two-player panel and before the Categories, side by side from tablet width', async ({
  page,
}) => {
  await page.goto('/');

  const duo = await boxOf(page, 'Two players, one screen');
  const trending = await boxOf(page, 'Trending');
  const popular = await boxOf(page, 'Popular this week');
  const categories = await boxOf(page, 'Categories');
  expect(trending.top).toBeGreaterThan(duo.bottom);
  expect(categories.top).toBeGreaterThan(Math.max(trending.bottom, popular.bottom));
  if ((page.viewportSize()?.width ?? 0) >= 768) {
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
