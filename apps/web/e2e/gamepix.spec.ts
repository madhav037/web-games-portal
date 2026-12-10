import { expect, test } from '@playwright/test';
import { blockGameHosts } from './block-game-hosts';

test.beforeEach(blockGameHosts);

test('a GamePix sample Game shows on the home page', async ({ page }) => {
  await page.goto('/');

  await expect(page.getByRole('main').getByText('Marble Garden').first()).toBeVisible();
});

test('search finds a GamePix sample Game by its title', async ({ page }) => {
  await page.goto('/search?q=marble');

  await expect(page.getByRole('region', { name: 'Results' }).getByRole('link').first()).toHaveText(
    'Marble Garden',
  );
});

test('a GamePix Game page frames the GamePix embed URL with our sid', async ({ page }) => {
  await page.goto('/game/marble-garden');

  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Marble Garden');
  await expect(page.getByTitle('Play Marble Garden')).toHaveAttribute(
    'src',
    'https://play.gamepix.com/marble-garden/embed?sid=ci-dummy-sid',
  );
});

test('a GamePix sample Game is listed on its Category page beside Playgama Games and counted', async ({
  page,
}) => {
  await page.goto('/category/puzzle');
  const marbleGarden = page.getByRole('link', { name: 'Marble Garden' });
  const grid = page.getByRole('main').getByRole('list').filter({ has: marbleGarden });

  await expect(grid.getByRole('link', { name: 'Sudoku Online' })).toBeVisible();
  const listed = await grid.getByRole('listitem').count();
  await expect(page.getByText(`${listed} games, every one free`)).toBeVisible();
});

test('the low-quality GamePix sample Game is on no page and its Game URL is not found', async ({
  page,
}) => {
  await page.goto('/');
  await expect(page.getByRole('main').getByText('Marble Garden').first()).toBeVisible();
  await expect(page.getByRole('main').getByText('Box Stacker')).toHaveCount(0);

  await page.goto('/category/arcade');
  await expect(page.getByRole('main').getByText('Box Stacker')).toHaveCount(0);

  await page.goto('/search?q=box%20stacker');
  await expect(
    page.getByRole('region', { name: 'Results' }).getByRole('link', { name: 'Box Stacker' }),
  ).toHaveCount(0);

  const response = await page.goto('/game/box-stacker');
  expect(response?.status()).toBe(404);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    'Box Stacker has left the arcade',
  );
});

test('a Game on both Feeds is listed once, as the Playgama copy, and the GamePix copy is not found', async ({
  page,
}) => {
  await page.goto('/search?q=backgammon');

  const results = page.getByRole('region', { name: 'Results' }).getByRole('link', {
    name: 'Backgammon',
    exact: true,
  });
  await expect(results).toHaveCount(1);
  await expect(results).toHaveAttribute('href', '/game/backgammon');

  const response = await page.goto('/game/backgammon-2');
  expect(response?.status()).toBe(404);
  await expect(page.getByRole('heading', { level: 1 })).toContainText('has left the arcade');
});
