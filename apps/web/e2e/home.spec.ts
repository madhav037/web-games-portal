import { expect, type Page, test } from '@playwright/test';
import { blockGameHosts } from './block-game-hosts';
import { expectEachGameOnce, rankingRows } from './home-page';

const canHover = (page: Page) => page.evaluate(() => matchMedia('(hover: hover)').matches);
const newThisWeek = (page: Page) => page.getByRole('region', { name: 'New this week' });

test.beforeEach(blockGameHosts);

test('the home page opens on Today’s pick, which plays from its art or the Play disc', async ({
  page,
}) => {
  await page.goto('/');

  const pick = page.getByRole('region', { name: 'Today’s pick' });
  const title = await page.getByRole('heading', { level: 1 }).textContent();
  expect(title).toBeTruthy();
  await expect(pick.getByText(/^\w{3}, \w{3} \d{1,2}$/)).toBeVisible();

  await page.getByRole('link', { name: `Play ${title}`, exact: true }).click();
  await expect(page).toHaveURL(/\/game\/[a-z0-9-]+$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(title ?? '');
});

test('mood chips lead to a Category or Tag page', async ({ page }) => {
  await page.goto('/');

  await page
    .getByRole('navigation', { name: 'In the mood for' })
    .getByRole('link', { name: 'With a friend' })
    .click();

  await expect(page).toHaveURL('/category/2-player-multiplayer');
});

test('New this week shows dated, titled tiles that open their Game page', async ({ page }) => {
  await page.goto('/');

  await expect(newThisWeek(page).getByText('Added in the last 7 days')).toBeVisible();
  const tile = newThisWeek(page).getByRole('listitem').getByRole('link').first();
  const title = (await tile.textContent()) ?? '';
  expect(title).not.toBe('');
  await expect(tile.locator('img')).toHaveAttribute('alt', '');

  await tile.click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(title);
});

test('a home tile without square art loads it from our Thumbnail copy on port 3007', async ({
  page,
}) => {
  await page.goto('/');

  const art = page.locator('a[href="/game/paper-plane-drift"] img').first();
  const copy =
    /^http:\/\/127\.0\.0\.1:3007\/thumbnails\/thumbnails\/v1\/paper-plane-drift\/[0-9a-f]{16}\//;
  await expect(art).toHaveAttribute('src', new RegExp(`${copy.source}w640\\.webp$`));
  const srcSet = (await art.getAttribute('srcset')) ?? '';
  expect(srcSet.split(', ').map((candidate) => candidate.split(' ')[1])).toEqual([
    '160w',
    '320w',
    '480w',
    '640w',
    '960w',
    '1280w',
  ]);
  for (const candidate of srcSet.split(', ')) {
    expect(candidate).toMatch(copy);
  }
  await expect(art).toHaveAttribute('sizes', /\S/);
  await art.scrollIntoViewIfNeeded();
  await expect
    .poll(() => art.evaluate((image: HTMLImageElement) => image.naturalWidth))
    .toBeGreaterThan(0);
});

test('Mosaic cells are square on desktop, so square art is not cropped', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'phone rows keep their fixed height');
  await page.goto('/');

  const cells = await newThisWeek(page).getByRole('listitem').all();
  expect(cells.length).toBeGreaterThan(0);
  for (const cell of cells) {
    const box = await cell.boundingBox();
    expect(Math.abs((box?.width ?? 0) - (box?.height ?? -1))).toBeLessThanOrEqual(1);
  }
});

test('no Game shows twice in the rows above the Categories', async ({ page }) => {
  await page.goto('/');

  await expectEachGameOnce(page);
});

test('with no play stats the home page shows neither Trending nor Popular this week', async ({
  page,
}) => {
  await page.goto('/');

  await expect(page.getByRole('region', { name: 'Categories' })).toBeVisible();
  for (const { name } of rankingRows) {
    await expect(page.getByRole('region', { name, exact: true })).toHaveCount(0);
  }
});

test('the two-player panel puts two Same-screen 2-player Games side by side', async ({ page }) => {
  await page.goto('/');

  const links = page
    .getByRole('region', { name: 'Two players, one screen' })
    .locator('a[href^="/game/"]');
  await expect(links).toHaveCount(2);
  expect(
    (await links.evaluateAll((all) => all.map((link) => link.getAttribute('href')))).sort(),
  ).toEqual(['/game/backgammon', '/game/master-chess']);
});

test('the two-player panel leads to every Same-screen 2-player Game', async ({ page }) => {
  await page.goto('/');

  await page
    .getByRole('region', { name: 'Two players, one screen' })
    .getByRole('link', { name: 'See all' })
    .click();

  await expect(page).toHaveURL('/two-player');
});

test('the page ends with the Categories and a way to every Game, with no endless scroll', async ({
  page,
}) => {
  await page.goto('/');

  await expect(page.getByRole('region', { name: 'Categories' }).getByRole('link')).not.toHaveCount(
    0,
  );
  const more = page.getByRole('region', { name: 'More games' });
  await expect(more).toContainText(/\d+ games, every one free/);
  await more.getByRole('link', { name: 'Show more games' }).click();

  await expect(page).toHaveURL('/browse');
});

test('a tile lifts and tilts on hover', async ({ page }) => {
  await page.goto('/');
  test.skip(!(await canHover(page)), 'this device has no hover');
  const tile = newThisWeek(page).getByRole('listitem').getByRole('link').first();

  await tile.hover();

  await expect(tile).toHaveCSS('translate', '0px -4px');
});

test('a hovered tile stays still when the device asks for reduced motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  test.skip(!(await canHover(page)), 'this device has no hover');
  const tile = newThisWeek(page).getByRole('listitem').getByRole('link').first();

  await tile.hover();

  await expect(tile).toHaveCSS('translate', 'none');
});

test.describe('at 360 px wide', () => {
  test.use({ viewport: { width: 360, height: 780 } });

  test('the home page has no sideways scroll and New this week fills three columns', async ({
    page,
  }) => {
    await page.goto('/');
    const columns = await newThisWeek(page)
      .getByRole('list')
      .evaluate((grid) => getComputedStyle(grid).gridTemplateColumns.split(' ').length);
    expect(columns).toBe(3);

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBe(0);
  });
});
