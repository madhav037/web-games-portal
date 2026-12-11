import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, type APIRequestContext, type Page, test } from '@playwright/test';
import { blockGameHosts } from './block-game-hosts';
import { apiBaseUrl, fakeGamepixUrl, fakePlaygamaUrl } from './site';

test.beforeEach(blockGameHosts);

const gameLink = (page: Page, slug = 'tile-valley') =>
  page.getByRole('main').locator(`a[href="/game/${slug}"]`);

const pagesListingTheGame = ['/', '/category/puzzle', '/search?q=tile%20valley'];

const workerLog = resolve(process.env.STACK_LOG_DIR ?? '../../stack-logs', 'worker.log');

async function switchInFake(
  request: APIRequestContext,
  slug: string,
  state: 'broken' | 'fixed',
  fakeUrl = fakePlaygamaUrl,
) {
  expect((await request.post(`${fakeUrl}/__fake/games/${slug}/${state}`)).status()).toBe(204);
}

function runHealthCheck() {
  execFileSync('pnpm', ['--workspace-root', 'health-check'], { stdio: 'inherit' });
}

async function gameStatus(request: APIRequestContext, slug = 'tile-valley') {
  return (await request.get(`${apiBaseUrl}/v1/games/${slug}`)).status();
}

async function listedSlugs(request: APIRequestContext) {
  const response = await request.get(`${apiBaseUrl}/v1/games`);
  const { data } = (await response.json()) as { data: { slug: string }[] };
  return data.map(({ slug }) => slug).sort();
}

function workerLogLinesWith(text: string) {
  return readFileSync(workerLog, 'utf8')
    .split('\n')
    .filter((line) => line.includes(text)).length;
}

function ageLastCheck(slug: string) {
  execFileSync('pnpm', ['--filter', '@wgp/db', 'exec', 'prisma', 'db', 'execute', '--stdin'], {
    input: `UPDATE game_health_checks SET checked_at = now() - interval '16 minutes'
      WHERE game_id = (SELECT id FROM games WHERE slug = '${slug}')`,
    stdio: ['pipe', 'inherit', 'inherit'],
  });
}

const safetyStops = () => workerLogLinesWith('safety-stop');

const fullHealthCheckRuns = () => workerLogLinesWith('Health check run');

const purgeRuns = () => workerLogLinesWith("Marked web's cached catalog stale");

test('a Game whose page stops answering answers 404 on the first view after the purge, on its Game, Games like and Challenge pages', async ({
  browser,
  page,
  request,
}) => {
  test.setTimeout(120_000);
  const gameViewer = await (await browser.newContext()).newPage();
  await blockGameHosts({ page: gameViewer });
  const challenge = await request.post(`${apiBaseUrl}/v1/challenges`, {
    data: { gameSlug: 'tile-valley', messageKey: 'play-with-me' },
  });
  expect(challenge.status()).toBe(201);
  const { code } = ((await challenge.json()) as { data: { code: string } }).data;
  const gamePages = ['/game/tile-valley', '/games-like/tile-valley', `/c/${code}`];
  for (const path of gamePages) {
    expect((await gameViewer.goto(path))?.status()).toBe(200);
  }
  for (const path of pagesListingTheGame) {
    await page.goto(path);
    await expect(gameLink(page).first()).toBeVisible();
  }
  const purgesBefore = purgeRuns();

  await switchInFake(request, 'tile-valley', 'broken');
  runHealthCheck();

  await expect.poll(() => gameStatus(request), { timeout: 60_000 }).toBe(404);
  await expect.poll(purgeRuns, { timeout: 60_000 }).toBeGreaterThan(purgesBefore);
  for (const path of gamePages) {
    expect((await gameViewer.goto(path))?.status(), path).toBe(404);
    await expect(gameViewer.getByRole('heading', { level: 1 })).toHaveText(/has left the arcade$/);
  }
  await gameViewer.context().close();
  for (const path of pagesListingTheGame) {
    await expect(async () => {
      await page.goto(path);
      await expect(gameLink(page)).toHaveCount(0);
    }).toPass({ timeout: 30_000 });
  }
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

test('a GamePix Game whose page stops answering leaves the site after the health check and comes back when fixed', async ({
  page,
  request,
}) => {
  test.setTimeout(180_000);
  const slug = 'marble-garden';
  const listingPaths = ['/', '/category/puzzle', '/search?q=marble'];
  for (const path of listingPaths) {
    await page.goto(path);
    await expect(gameLink(page, slug).first()).toBeVisible();
  }

  await switchInFake(request, slug, 'broken', fakeGamepixUrl);
  runHealthCheck();

  await expect.poll(() => gameStatus(request, slug), { timeout: 60_000 }).toBe(404);
  for (const path of listingPaths) {
    await expect(async () => {
      await page.goto(path);
      await expect(gameLink(page, slug)).toHaveCount(0);
    }).toPass({ timeout: 30_000 });
  }

  await switchInFake(request, slug, 'fixed', fakeGamepixUrl);
  runHealthCheck();

  await expect.poll(() => gameStatus(request, slug), { timeout: 60_000 }).toBe(200);
  for (const path of listingPaths) {
    await expect(async () => {
      await page.goto(path);
      await expect(gameLink(page, slug).first()).toBeVisible();
    }).toPass({ timeout: 30_000 });
  }
});

test('a Game reported as not loading leaves the site after the reported-games check alone', async ({
  page,
  request,
}) => {
  test.setTimeout(180_000);
  const slug = 'mahjong-lines';
  const listingPaths = ['/', '/category/puzzle'];
  expect(await listedSlugs(request)).toContain(slug);
  const fullRunsBefore = fullHealthCheckRuns();

  await switchInFake(request, slug, 'broken');
  ageLastCheck(slug);
  const reported = await request.post(`${apiBaseUrl}/v1/reports`, {
    data: { gameSlug: slug, reason: 'not-loading' },
  });
  expect(reported.status()).toBe(202);
  execFileSync('pnpm', ['--workspace-root', 'reported-games-check'], { stdio: 'inherit' });

  await expect.poll(() => gameStatus(request, slug), { timeout: 90_000 }).toBe(404);
  expect(await listedSlugs(request)).not.toContain(slug);
  for (const path of listingPaths) {
    await expect(async () => {
      await page.goto(path);
      await expect(gameLink(page, slug)).toHaveCount(0);
    }).toPass({ timeout: 30_000 });
  }
  expect(fullHealthCheckRuns()).toBe(fullRunsBefore);

  await switchInFake(request, slug, 'fixed');
  runHealthCheck();
  await expect.poll(() => gameStatus(request, slug), { timeout: 60_000 }).toBe(200);
  for (const path of listingPaths) {
    await expect(async () => {
      await page.goto(path);
      await expect(gameLink(page, slug).first()).toBeVisible();
    }).toPass({ timeout: 30_000 });
  }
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
