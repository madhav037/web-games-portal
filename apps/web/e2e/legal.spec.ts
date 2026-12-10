import { expect, type Page, test } from '@playwright/test';
import { blockGameHosts } from './block-game-hosts';

test.beforeEach(blockGameHosts);

const legalLinks = (page: Page) =>
  page.getByRole('navigation', { name: 'Legal' }).getByRole('link');

test('the privacy policy has one title, its last-updated date, the Draft notice, a canonical URL and stays out of the index', async ({
  page,
  baseURL,
}) => {
  await page.goto('/privacy');

  await expect(page.getByRole('heading', { level: 1 })).toHaveText(['Privacy policy']);
  await expect(page.getByText(/^Last updated \w+ \d{1,2}, \d{4}$/)).toBeVisible();
  await expect(page.getByRole('note')).toHaveText('Draft: owner and legal review before launch.');
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
    'href',
    new URL('/privacy', baseURL).href,
  );
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
});

test('the privacy policy says the Contact address is being set up while CONTACT_EMAIL is empty', async ({
  page,
}) => {
  await page.goto('/privacy');

  await expect(page.getByText('Our contact address is being set up.').first()).toBeVisible();
  await expect(page.locator('a[href^="mailto:"]')).toHaveCount(0);
});

test('the pages sitemap leaves the draft privacy policy out', async ({ request }) => {
  const xml = await (await request.get('/sitemaps/pages/sitemap.xml')).text();

  expect(xml).toContain('<loc>');
  expect(xml).not.toContain('/privacy');
});

for (const path of ['/', '/game/master-chess']) {
  test(`the footer on ${path} links to the privacy policy`, async ({ page }) => {
    await page.goto(path);

    await expect(legalLinks(page)).toHaveText(['Privacy']);
    await legalLinks(page).first().click();
    await expect(page).toHaveURL(/\/privacy$/);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Privacy policy');
  });
}
