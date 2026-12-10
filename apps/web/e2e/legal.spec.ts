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

test('the Contact page has one title, its last-updated date, the Draft notice, a canonical URL and stays out of the index', async ({
  page,
  baseURL,
}) => {
  await page.goto('/contact');

  await expect(page.getByRole('heading', { level: 1 })).toHaveText(['Contact us']);
  await expect(page.getByText(/^Last updated \w+ \d{1,2}, \d{4}$/)).toBeVisible();
  await expect(page.getByRole('note')).toHaveText('Draft: owner and legal review before launch.');
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
    'href',
    new URL('/contact', baseURL).href,
  );
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
});

test('the Contact page says the address is being set up while CONTACT_EMAIL is empty, and that no Account is needed', async ({
  page,
}) => {
  await page.goto('/contact');

  await expect(page.getByText('Our contact address is being set up.')).toBeVisible();
  await expect(page.locator('a[href^="mailto:"]')).toHaveCount(0);
  await expect(page.getByText("You don't need an Account to write to us.")).toBeVisible();
});

test('the Contact page points broken Games at Report a problem and Account deletion at the Account page', async ({
  page,
}) => {
  await page.goto('/contact');

  await expect(page.getByRole('heading', { level: 2 })).toHaveText([
    'What to include',
    'A game is broken?',
    'Privacy requests',
    'Parents and rights holders',
  ]);
  await expect(page.getByText('Report a problem')).toBeVisible();
  await page.getByRole('link', { name: 'Account page' }).click();
  await expect(page).toHaveURL(/\/account$/);
});

test('the Contact page is keyboard-reachable with a visible focus ring', async ({ page }) => {
  await page.goto('/contact');

  const accountLink = page.getByRole('link', { name: 'Account page' });
  await expect(accountLink).toHaveCSS('outline-style', 'none');
  for (let tab = 0; tab < 40; tab += 1) {
    await page.keyboard.press('Tab');
    if (await accountLink.evaluate((link) => link === document.activeElement)) break;
  }
  await expect(accountLink).toBeFocused();
  await expect(accountLink).not.toHaveCSS('outline-style', 'none');
});

test('the pages sitemap leaves the draft Legal pages out', async ({ request }) => {
  const xml = await (await request.get('/sitemaps/pages/sitemap.xml')).text();

  expect(xml).toContain('<loc>');
  expect(xml).not.toContain('/privacy');
  expect(xml).not.toContain('/contact');
});

for (const path of ['/', '/game/master-chess']) {
  test(`the footer on ${path} links to the privacy policy`, async ({ page }) => {
    await page.goto(path);

    await expect(legalLinks(page)).toHaveText(['Privacy', 'Contact']);
    await legalLinks(page).first().click();
    await expect(page).toHaveURL(/\/privacy$/);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Privacy policy');
  });
}

for (const path of ['/', '/game/master-chess']) {
  test(`the footer on ${path} links to the Contact page`, async ({ page }) => {
    await page.goto(path);

    await legalLinks(page).getByText('Contact').click();
    await expect(page).toHaveURL(/\/contact$/);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Contact us');
  });
}
