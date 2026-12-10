import { type BrowserContext, expect, type Page, test } from '@playwright/test';
import { blockGameHosts } from './block-game-hosts';
import { playAMinuteThenLeaveFullscreen, whatNextSheet } from './what-next';

const offerCopy = 'Play from your home screen';
const iphoneSafari =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';

const installOffer = (page: Page) => page.getByRole('region', { name: offerCopy });

const scriptsLoaded = new WeakMap<Page, string[]>();

async function newSession(context: BrowserContext, path: string) {
  const page = await context.newPage();
  const scripts: string[] = [];
  scriptsLoaded.set(page, scripts);
  page.on('response', (response) => {
    if (response.request().resourceType() === 'script') scripts.push(response.url());
  });
  await blockGameHosts({ page });
  await page.clock.install();
  await page.goto(path);
  return page;
}

async function secondSessionOnAGame(context: BrowserContext, slug: string) {
  const first = await newSession(context, '/');
  await first.close();
  return newSession(context, `/game/${slug}`);
}

function offerBrowserPrompt(context: BrowserContext) {
  return context.addInitScript(() => {
    addEventListener('load', () => {
      const prompt = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), {
        prompt: () => {
          document.documentElement.dataset.installPrompted = '';
          return Promise.resolve();
        },
      });
      dispatchEvent(prompt);
    });
  });
}

async function loadedScriptsMention(page: Page, text: string) {
  const scripts = scriptsLoaded.get(page) ?? [];
  expect(scripts.length).toBeGreaterThan(0);
  const bodies = await Promise.all(
    scripts.map(async (url) => (await page.request.get(url)).text()),
  );
  return bodies.some((body) => body.includes(text));
}

test.describe('with a browser install prompt', () => {
  test.beforeEach(({ context }) => offerBrowserPrompt(context));

  test('a first visit gets no install offer, even after a Game', async ({ context }) => {
    const page = await newSession(context, '/game/golf-orbit');

    await playAMinuteThenLeaveFullscreen(page);

    await expect(whatNextSheet(page)).toBeVisible();
    await expect(installOffer(page)).toBeHidden();
  });

  test('a second visit offers nothing while the Game runs, and its code is not loaded yet', async ({
    context,
  }) => {
    const page = await secondSessionOnAGame(context, 'golf-orbit');

    await expect(page.getByText(/^Loading /)).toBeHidden();

    await expect(installOffer(page)).toBeHidden();
    expect(await loadedScriptsMention(page, offerCopy)).toBe(false);
  });

  test('a second visit offers it once after a Game, and after Not now it stays away', async ({
    context,
  }) => {
    const page = await secondSessionOnAGame(context, 'golf-orbit');

    await playAMinuteThenLeaveFullscreen(page);
    const offer = installOffer(page);
    await expect(offer).toBeVisible();
    expect(await loadedScriptsMention(page, offerCopy)).toBe(true);
    await offer.getByRole('button', { name: 'Not now' }).click();
    await expect(offer).toBeHidden();
    await expect(whatNextSheet(page).getByRole('button', { name: 'Close' })).toBeFocused();

    await page.goto('/game/master-chess');
    await playAMinuteThenLeaveFullscreen(page);

    await expect(whatNextSheet(page)).toBeVisible();
    await expect(installOffer(page)).toBeHidden();
  });

  test('Install opens the browser’s install prompt', async ({ context }) => {
    const page = await secondSessionOnAGame(context, 'golf-orbit');

    await playAMinuteThenLeaveFullscreen(page);
    await installOffer(page).getByRole('button', { name: 'Install' }).click();

    await expect(page.locator('html')).toHaveAttribute('data-install-prompted', '');
    await expect(installOffer(page)).toBeHidden();
  });
});

test.describe('on iPhone Safari', () => {
  test.use({ userAgent: iphoneSafari });

  test('a second visit shows the Add to Home Screen hint instead of a button', async ({
    context,
  }) => {
    const page = await secondSessionOnAGame(context, 'golf-orbit');

    await playAMinuteThenLeaveFullscreen(page);

    const offer = installOffer(page);
    await expect(offer).toContainText('Tap Share, then Add to Home Screen.');
    await expect(offer.getByRole('button', { name: 'Install' })).toHaveCount(0);
  });
});
