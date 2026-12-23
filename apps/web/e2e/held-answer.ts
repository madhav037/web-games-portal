import type { Page } from '@playwright/test';

export async function holdFirstAnswer(page: Page, url: string, { skip = 0 } = {}) {
  let release = () => {};
  let sent = () => {};
  const released = new Promise<void>((resolve) => (release = resolve));
  const asked = new Promise<void>((resolve) => (sent = resolve));
  let handled = Promise.resolve();
  let seen = 0;
  await page.route(
    url,
    (route) =>
      seen++ < skip
        ? route.fallback()
        : (handled = (async () => {
            const response = await route.fetch();
            sent();
            await released;
            await route.fulfill({ response });
          })()),
    { times: skip + 1 },
  );
  return {
    asked,
    async answer() {
      release();
      await handled;
      await page.evaluate(
        () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
      );
    },
  };
}

export async function holdFirstRequest(page: Page, url: string, { skip = 0 } = {}) {
  let release = () => {};
  const released = new Promise<void>((resolve) => (release = resolve));
  let seen = 0;
  await page.route(
    url,
    async (route) => {
      if (seen++ < skip) return route.fallback();
      await released;
      await route.continue();
    },
    { times: skip + 1 },
  );
  return release;
}
