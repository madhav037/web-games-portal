import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';
import { signInAsAdmin } from './admin-steps';
import { blockGameHosts } from './block-game-hosts';
import { comparable } from './same-html';
import { allowAnalytics, expectOnePageView, expectPageView, fakeGa4, settle } from './fake-ga4';
import { useFreshClientIp } from './sign-in-steps';

test.beforeEach(blockGameHosts);

const clientNavigate = (page: Page, path: string) =>
  page.evaluate((to) => {
    const { next } = window as unknown as { next: { router: { push: (href: string) => void } } };
    next.router.push(to);
  }, path);

const banner = (page: Page) => page.getByRole('region', { name: 'Analytics cookies' });

test('a fresh home page shows the Consent banner and asks no Google host before a choice', async ({
  page,
}) => {
  const traffic = await fakeGa4(page);
  await page.goto('/');
  await expect(banner(page)).toBeVisible();
  await expect(banner(page).getByRole('link', { name: 'Privacy' })).toHaveAttribute(
    'href',
    '/privacy',
  );
  await settle(page);
  expect(traffic.googleRequests).toEqual([]);
});

test('the server HTML has the Consent banner before the header, so it is in the first paint', async ({
  request,
}) => {
  for (const path of ['/', '/category/puzzle']) {
    const html = await (await request.get(path)).text();
    const bannerStart = html.indexOf('<section aria-label="Analytics cookies"');
    expect(bannerStart, path).toBeGreaterThan(-1);
    expect(bannerStart, path).toBeLessThan(html.indexOf('<header'));
  }
});

test('a fresh Game page shows the Consent banner in the page under the title', async ({ page }) => {
  await page.goto('/game/master-chess');
  await expect(banner(page)).toHaveCount(1);
  await expect(banner(page)).toBeVisible();
  expect(await banner(page).evaluate((section) => getComputedStyle(section).position)).toBe(
    'static',
  );
});

test('the banner never covers the end of the page', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  const footer = await page.getByRole('contentinfo').boundingBox();
  const card = await banner(page).boundingBox();

  const footerBottom = footer ? footer.y + footer.height : Number.NaN;
  expect(footerBottom, 'footer bottom edge vs banner top edge').toBeLessThanOrEqual(
    card?.y ?? Number.NaN,
  );
  await page
    .getByRole('navigation', { name: 'Legal' })
    .getByRole('link', { name: 'Privacy' })
    .click();
  await expect(page).toHaveURL(/\/privacy$/);
});

test('"No thanks" hides the banner for good and nothing goes to Google', async ({ page }) => {
  const traffic = await fakeGa4(page);
  await page.goto('/');
  await banner(page).getByRole('button', { name: 'No thanks' }).click();
  await expect(banner(page)).toBeHidden();

  await page.reload();
  await expect(banner(page)).toBeHidden();
  await page.goto('/game/master-chess');
  await expect(banner(page)).toBeHidden();
  await settle(page);
  expect(traffic.googleRequests).toEqual([]);
});

test('"Allow analytics" loads gtag.js once and sends one page view of the path only', async ({
  page,
  baseURL,
}) => {
  const traffic = await fakeGa4(page);
  await page.goto('/?utm_source=newsletter&q=secret-search#top');
  await settle(page);
  expect(traffic.googleRequests).toEqual([]);

  await banner(page).getByRole('button', { name: 'Allow analytics' }).click();
  await expect(banner(page)).toBeHidden();

  const location = await expectOnePageView(traffic, '/');
  expect(location.origin).toBe(new URL(baseURL ?? '').origin);
  await settle(page);
  expect(traffic.pageViews).toHaveLength(1);
  expect(traffic.gtagLoads).toHaveLength(1);
  expect(traffic.pageViews[0]?.searchParams.get('dt')).toBe(await page.title());
  expect(traffic.googleRequests.join(' ')).not.toMatch(/newsletter|secret-search/);
});

test('a choice of "Allow analytics" stored earlier starts GA4 on the next visit without the banner', async ({
  page,
}) => {
  const traffic = await fakeGa4(page);
  await page.goto('/?q=secret-referrer');
  await banner(page).getByRole('button', { name: 'Allow analytics' }).click();
  await expectOnePageView(traffic, '/');
  traffic.pageViews.length = 0;
  traffic.gtagLoads.length = 0;

  await page.evaluate(() => location.assign('/game/master-chess?from=share'));
  await expect(page).toHaveURL(/\/game\/master-chess\?from=share$/);
  await expect(banner(page)).toBeHidden();
  await expectOnePageView(traffic, '/game/master-chess');
  expect(traffic.pageViews[0]?.searchParams.get('dr')).toBe(new URL('/', page.url()).href);
  expect(traffic.gtagLoads).toHaveLength(1);
});

test('the admin path shows no banner and asks no Google host, even with analytics allowed', async ({
  page,
  context,
}) => {
  const traffic = await fakeGa4(page);
  await page.goto('/admin');
  await settle(page);
  await expect(banner(page)).toHaveCount(0);

  await allowAnalytics(context);
  await page.goto('/admin');
  await settle(page);
  await expect(banner(page)).toHaveCount(0);
  expect(traffic.googleRequests).toEqual([]);
});

test('the login link page asks no Google host, so its token never reaches Google', async ({
  page,
  context,
}) => {
  await allowAnalytics(context);
  const traffic = await fakeGa4(page);
  await page.goto('/sign-in/confirm?token=not-a-real-token');
  await settle(page);
  expect(traffic.googleRequests).toEqual([]);

  await clientNavigate(page, '/library');
  await expectPageView(page, traffic, 1, '/library');
  expect(traffic.googleRequests.join(' ')).not.toContain('not-a-real-token');
});

test('built with a GA4 ID, the Analytics page links to Google Analytics in a new tab and asks no Google host', async ({
  page,
  context,
  request,
}, testInfo) => {
  await useFreshClientIp(page, testInfo, '198.51.100');
  await allowAnalytics(context);
  const traffic = await fakeGa4(page);
  await signInAsAdmin(page, request);
  traffic.googleRequests.length = 0;

  await page.goto('/admin/analytics');

  const link = page
    .getByRole('region', { name: 'Visitors' })
    .getByRole('link', { name: /^Visitors, sources and countries in Google Analytics/ });
  await expect(link).toHaveAttribute('href', 'https://analytics.google.com/analytics/web/');
  await expect(link).toHaveAttribute('target', '_blank');
  await expect(link).toHaveAttribute('rel', 'noopener noreferrer');
  await expect(page.getByText('Google Analytics is not set up yet')).toHaveCount(0);
  await settle(page);
  expect(traffic.googleRequests).toEqual([]);
});

test('the home page server HTML is the same with no choice, "No thanks" and "Allow analytics"', async ({
  page,
  context,
  baseURL,
}) => {
  await fakeGa4(page);
  const serverHtml = async () => comparable(await (await page.request.get('/')).text());

  await page.goto('/');
  const unset = await serverHtml();
  await banner(page).getByRole('button', { name: 'No thanks' }).click();
  const denied = await serverHtml();
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await banner(page).getByRole('button', { name: 'Allow analytics' }).click();
  await context.addCookies([{ name: '_ga', value: 'GA1.1.123456789.1765400000', url: baseURL }]);
  const granted = await serverHtml();

  expect(denied).toEqual(unset);
  expect(granted).toEqual(unset);
});

test('the banner passes axe and the keyboard reaches it and moves on past it', async ({ page }) => {
  await page.goto('/');
  await expect(banner(page)).toBeVisible();
  const { violations } = await new AxeBuilder({ page })
    .include('section[aria-label="Analytics cookies"]')
    .analyze();
  expect(violations).toEqual([]);

  const inBanner = () =>
    page.evaluate(
      () => document.activeElement?.closest('section[aria-label="Analytics cookies"]') !== null,
    );
  let presses = 0;
  while (!(await inBanner()) && presses < 200) {
    await page.keyboard.press('Tab');
    presses += 1;
  }
  await expect(banner(page).getByRole('link', { name: 'Privacy' })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(banner(page).getByRole('button', { name: 'Allow analytics' })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(banner(page).getByRole('button', { name: 'No thanks' })).toBeFocused();
  await page.keyboard.press('Tab');
  expect(await inBanner()).toBe(false);
});

test('client navigation home, Category, Game sends one page view each, path and title only', async ({
  page,
  context,
}) => {
  await allowAnalytics(context);
  const traffic = await fakeGa4(page);
  await page.goto('/?utm_source=newsletter');
  await expectPageView(page, traffic, 1, '/');
  await page.evaluate(() => Object.assign(window, { sameDocument: true }));

  await clientNavigate(page, '/category/puzzle');
  await expect(page).toHaveTitle('Puzzle games: play free on Playnest');
  await expectPageView(page, traffic, 2, '/category/puzzle');

  const game = page.getByRole('main').locator('a[href^="/game/"]').first();
  const gamePath = (await game.getAttribute('href')) ?? '';
  await game.click();
  await expect(page).toHaveURL(gamePath);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page).toHaveTitle(
    `${await page.getByRole('heading', { level: 1 }).textContent()}: play free on Playnest`,
  );
  await expectPageView(page, traffic, 3, gamePath);

  await settle(page);
  expect(await page.evaluate(() => 'sameDocument' in window)).toBe(true);
  expect(traffic.pageViews).toHaveLength(3);
  expect(traffic.gtagLoads).toHaveLength(1);
});

test('a reload sends one page view, not two', async ({ page, context }) => {
  await allowAnalytics(context);
  const traffic = await fakeGa4(page);
  await page.goto('/category/puzzle');
  await expectPageView(page, traffic, 1, '/category/puzzle');

  await page.reload();
  await expectPageView(page, traffic, 2, '/category/puzzle');
  await settle(page);
  expect(traffic.pageViews).toHaveLength(2);
});

test('a client navigation that changes only the query sends nothing', async ({ page, context }) => {
  await allowAnalytics(context);
  const traffic = await fakeGa4(page);
  await page.goto('/search?q=golf');
  await expectPageView(page, traffic, 1, '/search');

  await clientNavigate(page, '/search?q=chess');
  await expect(page).toHaveURL('/search?q=chess');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Results for “chess”');
  await settle(page);
  expect(traffic.pageViews).toHaveLength(1);
});

test('a client navigation into the admin path sends nothing', async ({ page, context }) => {
  await allowAnalytics(context);
  const traffic = await fakeGa4(page);
  await page.goto('/');
  await expectPageView(page, traffic, 1, '/');

  await clientNavigate(page, '/admin');
  await expect(page).toHaveURL(/\/admin(\/|$)/);
  await settle(page);
  expect(traffic.pageViews).toHaveLength(1);
});

test('after "No thanks" client navigation sends nothing to Google', async ({ page }) => {
  const traffic = await fakeGa4(page);
  await page.goto('/');
  await banner(page).getByRole('button', { name: 'No thanks' }).click();

  await clientNavigate(page, '/category/puzzle');
  await expect(page).toHaveURL('/category/puzzle');
  await page.getByRole('main').locator('a[href^="/game/"]').first().click();
  await expect(page).toHaveURL(/\/game\//);
  await settle(page);
  expect(traffic.googleRequests).toEqual([]);
});
