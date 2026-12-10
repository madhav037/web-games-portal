import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, type APIRequestContext, type Page, test } from '@playwright/test';
import { blockGameHosts } from './block-game-hosts';
import { apiBaseUrl, fakePlaygamaUrl } from './site';

test.beforeEach(blockGameHosts);

const gameLink = (page: Page) => page.getByRole('main').locator('a[href="/game/tile-valley"]');

const pagesListingTheGame = ['/', '/category/puzzle', '/search?q=tile%20valley'];

const workerLog = resolve(process.env.STACK_LOG_DIR ?? '../../stack-logs', 'worker.log');

async function switchInFake(request: APIRequestContext, slug: string, state: 'broken' | 'fixed') {
  expect((await request.post(`${fakePlaygamaUrl}/__fake/games/${slug}/${state}`)).status()).toBe(
    204,
  );
}

function runHealthCheck() {
  execFileSync('pnpm', ['--workspace-root', 'health-check'], { stdio: 'inherit' });
}

async function gameStatus(request: APIRequestContext) {
  return (await request.get(`${apiBaseUrl}/v1/games/tile-valley`)).status();
}

async function listedSlugs(request: APIRequestContext) {
  const response = await request.get(`${apiBaseUrl}/v1/games`);
  const { data } = (await response.json()) as { data: { slug: string }[] };
  return data.map(({ slug }) => slug).sort();
}

function safetyStops() {
  return readFileSync(workerLog, 'utf8')
    .split('\n')
    .filter((line) => line.includes('safety-stop')).length;
}

test('a Game whose page stops answering leaves the site after the health check', async ({
  page,
  request,
}) => {
  test.setTimeout(120_000);
  for (const path of pagesListingTheGame) {
    await page.goto(path);
    await expect(gameLink(page).first()).toBeVisible();
  }

  await switchInFake(request, 'tile-valley', 'broken');
  runHealthCheck();

  await expect.poll(() => gameStatus(request), { timeout: 60_000 }).toBe(404);
  for (const path of pagesListingTheGame) {
    await expect(async () => {
      await page.goto(path);
      await expect(gameLink(page)).toHaveCount(0);
    }).toPass({ timeout: 30_000 });
  }
  await expect(async () => {
    const response = await page.goto('/game/tile-valley');
    expect(response?.status()).toBe(404);
  }).toPass({ timeout: 30_000 });
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/has left the arcade$/);
});

test('a broken Game whose page answers again comes back after the health check', async ({
  page,
  request,
}) => {
  test.setTimeout(180_000);
  await switchInFake(request, 'tile-valley', 'broken');
  runHealthCheck();
  await expect.poll(() => gameStatus(request), { timeout: 60_000 }).toBe(404);

  await switchInFake(request, 'tile-valley', 'fixed');
  runHealthCheck();

  await expect.poll(() => gameStatus(request), { timeout: 60_000 }).toBe(200);
  await expect(async () => {
    await page.goto('/');
    await expect(gameLink(page).first()).toBeVisible();
  }).toPass({ timeout: 30_000 });
  await expect(async () => {
    const response = await page.goto('/game/tile-valley');
    expect(response?.status()).toBe(200);
  }).toPass({ timeout: 30_000 });
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Tile Valley');
});

test('the health check changes nothing when every Game page fails at once', async ({ request }) => {
  test.setTimeout(120_000);
  const before = await listedSlugs(request);
  const stopsBefore = safetyStops();

  await switchInFake(request, 'all', 'broken');
  try {
    runHealthCheck();
    await expect.poll(safetyStops, { timeout: 60_000 }).toBeGreaterThan(stopsBefore);
  } finally {
    await switchInFake(request, 'all', 'fixed');
  }

  expect(before.length).toBeGreaterThan(0);
  expect(await listedSlugs(request)).toEqual(before);
});
