import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';
import { blockGameHosts } from './block-game-hosts';
import { expectOnePageView, fakeGa4, settle } from './fake-ga4';

test.beforeEach(blockGameHosts);

const banner = (page: Page) => page.getByRole('region', { name: 'Analytics cookies' });
const legal = (page: Page) => page.getByRole('navigation', { name: 'Legal' });
const settingsButton = (page: Page) => legal(page).getByRole('button', { name: 'Cookie settings' });
const settings = (page: Page) => page.getByRole('dialog', { name: 'Cookie settings' });
const choice = (page: Page, name: string) =>
  settings(page).getByRole('group', { name: 'Analytics cookies' }).getByRole('button', { name });

const openSettings = async (page: Page) => {
  await settingsButton(page).click();
  await expect(settings(page)).toBeVisible();
};

const sendGlobalPrivacyControl = (page: Page) =>
  page.addInitScript(() =>
    Object.defineProperty(Navigator.prototype, 'globalPrivacyControl', { get: () => true }),
  );

test('the footer offers Cookie settings after Contact', async ({ page }) => {
  await page.goto('/');
  const items = legal(page).getByRole('listitem');
  await expect(items).toHaveText(['Privacy', 'Terms', 'Contact', 'Cookie settings']);
});

test('Allow, then Cookie settings off: no more page views on navigation and the _ga cookies are gone', async ({
  page,
  context,
  baseURL,
}) => {
  const traffic = await fakeGa4(page);
  await page.goto('/');
  await banner(page).getByRole('button', { name: 'Allow analytics' }).click();
  await expectOnePageView(traffic, '/');
  await context.addCookies([
    { name: '_ga', value: 'GA1.1.123456789.1765400000', url: baseURL },
    { name: '_ga_CI00TEST1', value: 'GS2.1.s1765400000$o1$g0', url: baseURL },
  ]);

  await openSettings(page);
  await expect(settings(page)).toContainText('Analytics on');
  await expect(choice(page, 'Allow analytics')).toHaveAttribute('aria-pressed', 'true');
  await choice(page, 'No thanks').click();
  await expect(settings(page)).toContainText('Analytics off');
  await expect(settings(page)).toContainText('You chose “No thanks” on');
  await expect(choice(page, 'No thanks')).toHaveAttribute('aria-pressed', 'true');

  expect((await context.cookies()).filter(({ name }) => name.startsWith('_ga'))).toEqual([]);
  expect(
    await page.evaluate(
      () => (window as unknown as Record<string, unknown>)['ga-disable-G-CI00TEST1'],
    ),
  ).toBe(true);

  await page.keyboard.press('Escape');
  await legal(page).getByRole('link', { name: 'Terms' }).click();
  await expect(page).toHaveURL(/\/terms$/);
  await settle(page);
  await page.goto('/game/master-chess');
  await settle(page);
  expect(traffic.pageViews).toHaveLength(1);
  await expect(banner(page)).toBeHidden();
});

test('Allow in one tab, then No thanks in a second tab: the first tab sends no more page views', async ({
  page,
  context,
}) => {
  const traffic = await fakeGa4(page);
  await page.goto('/');
  await banner(page).getByRole('button', { name: 'Allow analytics' }).click();
  await expectOnePageView(traffic, '/');

  const second = await context.newPage();
  await blockGameHosts({ page: second });
  await fakeGa4(second);
  await second.goto('/terms');
  await openSettings(second);
  await choice(second, 'No thanks').click();
  await expect(settings(second)).toContainText('Analytics off');

  await page.bringToFront();
  await legal(page).getByRole('link', { name: 'Privacy' }).click();
  await expect(page).toHaveURL(/\/privacy$/);
  await settle(page);
  expect(traffic.pageViews).toHaveLength(1);
});

test('a choice in one tab takes the banner away in another open tab', async ({ page, context }) => {
  const traffic = await fakeGa4(page);
  await page.goto('/');
  await expect(banner(page)).toBeVisible();

  const second = await context.newPage();
  await blockGameHosts({ page: second });
  await fakeGa4(second);
  await second.goto('/terms');
  await banner(second).getByRole('button', { name: 'No thanks' }).click();
  await expect(banner(second)).toBeHidden();

  await page.bringToFront();
  await expect(banner(page)).toBeHidden();
  await legal(page).getByRole('link', { name: 'Privacy' }).click();
  await expect(page).toHaveURL(/\/privacy$/);
  await settle(page);
  expect(traffic.pageViews).toHaveLength(0);
});

test('No thanks, then Cookie settings on: GA4 starts without a reload', async ({ page }) => {
  const traffic = await fakeGa4(page);
  await page.goto('/');
  await banner(page).getByRole('button', { name: 'No thanks' }).click();
  await settle(page);
  expect(traffic.googleRequests).toEqual([]);
  await page.evaluate(() => {
    (window as unknown as Record<string, unknown>).sameDocument = true;
  });

  await openSettings(page);
  await expect(settings(page)).toContainText('You chose “No thanks” on');
  await choice(page, 'Allow analytics').click();
  await expect(settings(page)).toContainText('Analytics on');

  await expectOnePageView(traffic, '/');
  expect(traffic.gtagLoads).toHaveLength(1);
  expect(
    await page.evaluate(() => (window as unknown as Record<string, unknown>).sameDocument),
  ).toBe(true);
});

test('with Global Privacy Control on, no banner and no Google request, and Cookie settings can still turn analytics on', async ({
  page,
}) => {
  await sendGlobalPrivacyControl(page);
  const traffic = await fakeGa4(page);
  await page.goto('/');
  await settle(page);
  await expect(banner(page)).toBeHidden();
  expect(await page.evaluate(() => 'consentAsk' in document.documentElement.dataset)).toBe(false);
  expect(traffic.googleRequests).toEqual([]);

  await page.goto('/game/master-chess');
  await settle(page);
  await expect(banner(page)).toBeHidden();
  expect(traffic.googleRequests).toEqual([]);

  await openSettings(page);
  await expect(settings(page)).toContainText('Your browser sends Global Privacy Control');
  await expect(choice(page, 'No thanks')).toHaveAttribute('aria-pressed', 'true');
  await choice(page, 'Allow analytics').click();
  await expectOnePageView(traffic, '/game/master-chess');

  await page.reload();
  await settle(page);
  await expect(banner(page)).toBeHidden();
  await expect.poll(() => traffic.pageViews.length).toBe(2);
});

test('the Cookie settings panel passes axe and works by keyboard', async ({ page }) => {
  await page.goto('/');
  await settingsButton(page).focus();
  await page.keyboard.press('Enter');
  await expect(settings(page)).toBeVisible();
  await expect(settings(page)).toContainText("You haven't chosen yet.");

  const { violations } = await new AxeBuilder({ page }).include('dialog[open]').analyze();
  expect(violations).toEqual([]);

  await choice(page, 'No thanks').focus();
  await page.keyboard.press('Enter');
  await expect(choice(page, 'No thanks')).toHaveAttribute('aria-pressed', 'true');
  await expect(banner(page)).toBeHidden();
  await page.keyboard.press('Shift+Tab');
  await expect(choice(page, 'Allow analytics')).toBeFocused();
  await page.keyboard.press('Space');
  await expect(choice(page, 'Allow analytics')).toHaveAttribute('aria-pressed', 'true');
  await expect(choice(page, 'No thanks')).toHaveAttribute('aria-pressed', 'false');

  await page.keyboard.press('Escape');
  await expect(settings(page)).toBeHidden();
  await expect(settingsButton(page)).toBeFocused();
});
