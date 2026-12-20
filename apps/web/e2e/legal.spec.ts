import { expect, type Page, test } from '@playwright/test';
import { blockGameHosts } from './block-game-hosts';
import { openSignIn } from './sign-in-steps';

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

test('the privacy policy describes Google Analytics, its _ga cookies and the Consent choice, even with no GA4 ID', async ({
  page,
}) => {
  await page.goto('/privacy');

  await expect(page.getByText('Last updated December 20, 2026')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Analytics' })).toBeVisible();
  await expect(page.getByText(/sets two more cookies,\s+_ga and _ga_<id>/)).toBeVisible();
  await expect(page.getByText(/Your Consent choice/)).toBeVisible();
  await expect(page.getByText('Google Analytics, only if you choose')).toBeVisible();
  await expect(page.getByText(/We set no analytics or advertising cookies today/)).toHaveCount(0);
});

test('the privacy policy says what friend-room chat stores, who sees it and for how long', async ({
  page,
}) => {
  await page.goto('/privacy');

  const rooms = page.locator('section', {
    has: page.getByRole('heading', { name: 'Friend rooms and chat' }),
  });
  await expect(
    rooms.getByText(/the chat name you pick, which is\s+never your email/),
  ).toBeVisible();
  await expect(rooms.getByText(/Only the people in the room see its messages/)).toBeVisible();
  await expect(rooms.getByText(/Messages are deleted 30 days after they are sent/)).toBeVisible();
  await expect(rooms.getByText(/When you delete your Account, your messages/)).toBeVisible();
  await expect(rooms.getByText(/A room with no message for\s+30 days closes/)).toBeVisible();
  await expect(rooms.getByText(/a room you own passes to the friend who joined it/)).toBeVisible();
  await expect(page.getByText('Chat messages: 30 days.', { exact: false })).toBeVisible();
  await expect(
    rooms.getByText(/a copy of up to 20 of the room's messages ending at\s+the reported one/),
  ).toBeVisible();
  await expect(rooms.getByText(/Only our admins see a report/)).toBeVisible();
  await expect(rooms.getByText(/for 30\s+days after an admin decides it/)).toBeVisible();
  await expect(rooms.getByText(/neither of you sees the other's messages/)).toBeVisible();
  await expect(rooms.getByText(/A block is kept until you unblock them/)).toBeVisible();
  await expect(rooms.getByText(/the record of the report is deleted 180 days after/)).toBeVisible();
  await expect(
    rooms.getByText(/reports about you are closed and their copy is deleted/),
  ).toBeVisible();
  await expect(rooms.getByText(/Strikes are deleted after 180\s+days/)).toBeVisible();
  await expect(
    page.getByText('Blocks: until you unblock or delete', { exact: false }),
  ).toBeVisible();
});

test('the privacy policy says Voice is never recorded, who sees IP addresses and how long a seat lasts', async ({
  page,
}) => {
  await page.goto('/privacy');

  const voice = page.locator('section', {
    has: page.getByRole('heading', { name: 'Voice in friend rooms' }),
  });
  await expect(voice.getByText(/Voice is never recorded or stored/)).toBeVisible();
  await expect(
    voice.getByText(/can see your IP address, unless we\s+relay all Voice/),
  ).toBeVisible();
  await expect(voice.getByText(/sees IP addresses as any network does/)).toBeVisible();
  await expect(voice.getByText(/for 45 seconds at a time/)).toBeVisible();
});

test('the privacy policy says how to withdraw through Cookie settings and that Global Privacy Control is honoured', async ({
  page,
}) => {
  await page.goto('/privacy');

  const rights = page.locator('section', {
    has: page.getByRole('heading', { name: 'Your rights' }),
  });
  await expect(
    rights.getByText(/withdraw your consent at any time in Cookie settings/),
  ).toBeVisible();
  await expect(rights.getByText(/We honour Global Privacy Control/)).toBeVisible();
  await expect(
    page.getByText(/clear this site.s data in your browser settings, and the site/),
  ).toHaveCount(0);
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

test('the terms have one title, their last-updated date, the Draft notice, a canonical URL and stay out of the index', async ({
  page,
  baseURL,
}) => {
  await page.goto('/terms');

  await expect(page.getByRole('heading', { level: 1 })).toHaveText(['Terms of use']);
  await expect(page.getByText(/^Last updated \w+ \d{1,2}, \d{4}$/)).toBeVisible();
  await expect(page.getByRole('note')).toHaveText('Draft: owner and legal review before launch.');
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
    'href',
    new URL('/terms', baseURL).href,
  );
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
});

test('the terms limit Accounts to people 13 and older and point rights holders at the Contact address', async ({
  page,
}) => {
  await page.goto('/terms');

  await expect(page.getByRole('region', { name: 'Accounts' })).toContainText('13 and older');
  const rightsHolders = page.getByRole('region', { name: 'Rights holders' });
  await expect(rightsHolders).toContainText('Our contact address is being set up.');
  await expect(rightsHolders.locator('a[href^="mailto:"]')).toHaveCount(0);
});

test('the pages sitemap leaves the draft Legal pages out', async ({ request }) => {
  const xml = await (await request.get('/sitemaps/pages/sitemap.xml')).text();

  expect(xml).toContain('<loc>');
  expect(xml).not.toContain('/privacy');
  expect(xml).not.toContain('/terms');
  expect(xml).not.toContain('/contact');
});

for (const path of ['/', '/game/master-chess']) {
  test(`the footer on ${path} links to the privacy policy`, async ({ page }) => {
    await page.goto(path);

    await expect(legalLinks(page)).toHaveText(['Privacy', 'Terms', 'Contact']);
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

for (const path of ['/', '/game/master-chess']) {
  test(`the footer on ${path} links to the terms`, async ({ page }) => {
    await page.goto(path);

    await legalLinks(page).getByText('Terms').click();
    await expect(page).toHaveURL(/\/terms$/);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Terms of use');
  });
}

test('the sign-in sheet links the terms and the privacy policy in a new tab', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => localStorage.setItem('age-answer', 'adult'));
  const sheet = await openSignIn(page);

  await expect(sheet.getByText('By signing in you agree to our')).toBeVisible();
  for (const [name, path] of [
    ['Terms (opens in a new tab)', '/terms'],
    ['Privacy policy (opens in a new tab)', '/privacy'],
  ]) {
    const link = sheet.getByRole('link', { name });
    await expect(link).toHaveAttribute('href', path);
    await expect(link).toHaveAttribute('target', '_blank');
  }

  const [terms] = await Promise.all([
    page.context().waitForEvent('page'),
    sheet.getByRole('link', { name: 'Terms (opens in a new tab)' }).click(),
  ]);
  await expect(terms.getByRole('heading', { level: 1 })).toHaveText('Terms of use');
  await expect(sheet).toBeVisible();
});

test('the age question carries no Terms line', async ({ page }) => {
  await page.goto('/');
  const sheet = await openSignIn(page);

  await expect(sheet.getByRole('heading', { name: 'What year were you born?' })).toBeVisible();
  await expect(sheet.getByRole('link', { name: /Terms/ })).toHaveCount(0);
});

test('the privacy policy says what Friends see as Presence, how briefly it is held, that it starts off and how to turn it on and off', async ({
  page,
}) => {
  await page.goto('/privacy');

  const presence = page.locator('section', {
    has: page.getByRole('heading', { name: 'Presence: what your Friends see' }),
  });
  await expect(presence.getByText(/in a room \(with its game\), playing a game/)).toBeVisible();
  await expect(presence.getByText(/never see a room's code/)).toBeVisible();
  await expect(presence.getByText(/only in memory, for at most 10 minutes/)).toBeVisible();
  await expect(presence.getByText(/never\s+stored in our database/)).toBeVisible();
  await expect(presence.getByText(/Show my activity to friends/)).toBeVisible();
  await expect(
    presence.getByText(/This starts off: your Friends see nothing until you turn on/),
  ).toBeVisible();
  await expect(page.getByText('Presence: at most 10 minutes, in memory only.')).toBeVisible();
});
