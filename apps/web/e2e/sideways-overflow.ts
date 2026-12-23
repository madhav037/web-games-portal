import type { Page } from '@playwright/test';

export const sidewaysOverflow = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

export const widestSidewaysOverflowThroughAnimations = (page: Page) =>
  page.evaluate(() => {
    const overflow = () =>
      document.documentElement.scrollWidth - document.documentElement.clientWidth;
    let widest = overflow();
    for (const animation of document.getAnimations()) {
      const timing = animation.effect?.getComputedTiming();
      const end = Number.isFinite(timing?.endTime)
        ? Number(timing?.endTime)
        : Number(timing?.duration);
      animation.pause();
      for (let time = 0; time <= end; time += 5) {
        animation.currentTime = time;
        widest = Math.max(widest, overflow());
      }
      animation.finish();
    }
    return widest;
  });
