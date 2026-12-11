import { expect, test } from '@playwright/test';
import { blockGameHosts } from './block-game-hosts';
import { apiBaseUrl } from './site';

test.beforeEach(blockGameHosts);

test('a Category page lists its Games under its name and real count', async ({ page }) => {
  const response = await page.goto('/category/puzzle');

  expect(response?.status()).toBe(200);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Puzzle');
  await expect(page.getByText(/^\d+ games?, every one free$/)).toBeVisible();
  await expect(page.getByRole('main').getByRole('link', { name: 'Sudoku Online' })).toBeVisible();
  await expect(page.getByRole('main').getByRole('link', { name: 'Golf Orbit' })).toHaveCount(0);
});

test('a Category page offers the other Categories at its end', async ({ page }) => {
  await page.goto('/category/sports');
  const more = page.getByRole('region', { name: 'More categories' });

  await expect(more.getByRole('link', { name: 'Puzzle' })).toBeVisible();
  await expect(more.getByRole('link', { name: 'Sports' })).toHaveCount(0);
});

test('an unknown Category is a 404', async ({ page }) => {
  const response = await page.goto('/category/horror');

  expect(response?.status()).toBe(404);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Wrong turn');
});

test('a desktop Category chip opens its Category page', async ({ page, isMobile }) => {
  test.skip(isMobile, 'the chip row is desktop only');
  await page.goto('/');

  await page
    .getByRole('navigation', { name: 'Categories' })
    .getByRole('link', { name: 'Sports' })
    .click();

  await expect(page).toHaveURL('/category/sports');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Sports');
});

test('Browse shows Category blocks that open Category pages, then every Game', async ({
  page,
  isMobile,
  request,
}) => {
  const catalog = (await (await request.get(`${apiBaseUrl}/v1/games?limit=100`)).json()) as {
    data: unknown[];
  };
  const total = catalog.data.length;
  await page.goto('/');
  if (isMobile) {
    await page
      .getByRole('navigation', { name: 'Main' })
      .getByRole('link', { name: 'Browse' })
      .click();
    await expect(page).toHaveURL('/browse');
  } else {
    await page.goto('/browse');
  }

  await expect(page.getByRole('heading', { level: 1 })).toHaveText('All games');
  await expect(page.getByText(`${total} games, every one free`)).toBeVisible();
  await expect(
    page.getByRole('region', { name: 'Newest first' }).getByRole('listitem'),
  ).toHaveCount(total);

  await page
    .getByRole('region', { name: 'Categories' })
    .getByRole('link', { name: 'Puzzle' })
    .click();
  await expect(page).toHaveURL('/category/puzzle');
});

test('a Category block on Browse loads its art from our Thumbnail copy on port 3007', async ({
  page,
}) => {
  await page.goto('/browse');

  const art = page
    .getByRole('region', { name: 'Categories' })
    .getByRole('link', { name: 'Puzzle' })
    .locator('img');
  const copy =
    /^http:\/\/127\.0\.0\.1:3007\/thumbnails\/thumbnails\/v1\/[a-z0-9-]+\/[0-9a-f]{16}\//;
  await expect(art).toHaveAttribute('src', new RegExp(`${copy.source}w640\\.webp$`));
  for (const candidate of ((await art.getAttribute('srcset')) ?? '').split(', ')) {
    expect(candidate).toMatch(copy);
  }
  await expect(art).toHaveAttribute('sizes', /\S/);
});
