import type { Page } from '@playwright/test';

export async function holdFirstAnswer(page: Page, url: string) {
  let release = () => {};
  let sent = () => {};
  const released = new Promise<void>((resolve) => (release = resolve));
  const asked = new Promise<void>((resolve) => (sent = resolve));
  let handled = Promise.resolve();
  await page.route(
    url,
    (route) =>
      (handled = (async () => {
        const response = await route.fetch();
        sent();
        await released;
        await route.fulfill({ response });
      })()),
    { times: 1 },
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
